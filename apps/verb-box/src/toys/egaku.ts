// 描く: draw with your finger. Slow strokes are thick and bright, fast ones thin; the lines glow
// and slowly fade away, so the canvas is never full.
import type { ToyDef } from '../engine/types';
import { clamp, note } from '../engine/lib';

interface Pt {
  x: number;
  y: number;
  w: number;
  t: number;
}

const FADE = 7; // seconds a line stays before it's gone

export const egaku: ToyDef = {
  hint: 'なぞって描く',
  create(c) {
    const strokes: Pt[][] = [];
    let cur: Pt[] | null = null;
    let dist = 0;

    return {
      down(p) {
        cur = [{ x: p.x, y: p.y, w: c.s * 0.012, t: c.t }];
        strokes.push(cur);
        dist = 0;
      },
      move(p) {
        if (!cur || !p.down) return;
        const last = cur[cur.length - 1];
        const d = Math.hypot(p.x - last.x, p.y - last.y);
        if (d < 2) return;
        const sp = Math.hypot(p.vx, p.vy) / c.s;
        const w = c.s * clamp(0.016 - sp * 0.004, 0.003, 0.016);
        cur.push({ x: p.x, y: p.y, w: last.w * 0.6 + w * 0.4, t: c.t });
        dist += d;
        // a soft note every so often, higher toward the top of the screen
        if (dist > c.s * 0.12) {
          dist = 0;
          const step = Math.round((1 - p.y / c.h) * 14);
          c.sound.tone({ freq: note(step, 220), dur: 0.5, vol: 0.035, attack: 0.03 });
        }
      },
      up() {
        cur = null;
      },
      update() {
        for (let i = strokes.length - 1; i >= 0; i--) {
          const s = strokes[i];
          while (s.length && c.t - s[0].t > FADE) s.shift();
          if (!s.length && s !== cur) strokes.splice(i, 1);
        }
      },
      draw(g) {
        g.lineCap = 'round';
        g.lineJoin = 'round';
        for (const pass of [0, 1]) {
          for (const s of strokes) {
            for (let i = 1; i < s.length; i++) {
              const a = s[i - 1];
              const b = s[i];
              const life = clamp(1 - (c.t - b.t) / FADE, 0, 1);
              if (pass === 0) {
                // glow under the line
                g.strokeStyle = `rgba(244,244,240,${0.08 * life})`;
                g.lineWidth = b.w * 5;
              } else {
                g.strokeStyle = `rgba(244,244,240,${0.9 * life})`;
                g.lineWidth = b.w;
              }
              g.beginPath();
              g.moveTo(a.x, a.y);
              g.lineTo(b.x, b.y);
              g.stroke();
            }
          }
        }
        g.lineCap = 'butt';
      },
    };
  },
};
