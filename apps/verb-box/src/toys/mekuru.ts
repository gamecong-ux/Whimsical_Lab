// めくる: drag a page from anywhere to fold it back; pull past the middle and it turns over.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, damp, rgba, seeded } from '../engine/lib';
import { clipHalfPlane, polygonArea, reflect, type Vec } from '../engine/geom';

export const mekuru: ToyDef = {
  hint: 'ページをつかんでめくる',
  create(c) {
    let page = 0;
    let C: Vec | null = null; // the grabbed corner
    let P: Vec = { x: 0, y: 0 }; // where that corner is now
    let start: Vec = { x: 0, y: 0 };
    let grabbing = false;
    let anim: 'none' | 'turn' | 'back' = 'none';
    let target: Vec = { x: 0, y: 0 };
    let moved = 0;

    const rect = () => {
      let H = Math.min(c.h * 0.6, (c.w * 0.82) / 0.72);
      const W = H * 0.72;
      H = W / 0.72;
      const x0 = c.w / 2 - W / 2;
      const y0 = c.h * 0.56 - H / 2;
      return { x0, y0, x1: x0 + W, y1: y0 + H, W, H };
    };
    const corners = () => {
      const r = rect();
      return [
        { x: r.x0, y: r.y0 },
        { x: r.x1, y: r.y0 },
        { x: r.x1, y: r.y1 },
        { x: r.x0, y: r.y1 },
      ];
    };

    function drawPage(g: CanvasRenderingContext2D, i: number) {
      const r = rect();
      // White paper with black ink.
      const ink = '#2a2a2c';
      const bg = g.createLinearGradient(r.x0, r.y0, r.x1, r.y1);
      bg.addColorStop(0, '#f2f2ee');
      bg.addColorStop(1, '#d9d9d5');
      g.fillStyle = bg;
      g.fillRect(r.x0, r.y0, r.W, r.H);
      const rnd = seeded(i * 7919 + 13);
      const kind = i % 4;
      const cx = r.x0 + r.W * (0.3 + rnd() * 0.4);
      const cy = r.y0 + r.H * (0.3 + rnd() * 0.4);
      g.save();
      g.beginPath();
      g.rect(r.x0, r.y0, r.W, r.H);
      g.clip();
      g.lineWidth = 1.5;
      g.strokeStyle = rgba(ink, 0.8);
      if (kind === 0) {
        for (let k = 1; k < 9; k++) {
          g.beginPath();
          g.arc(cx, cy, k * r.W * 0.07, 0, TAU);
          g.stroke();
        }
      } else if (kind === 1) {
        for (let k = 0; k < 14; k++) {
          const y = r.y0 + r.H * (0.12 + k * 0.055);
          g.beginPath();
          g.moveTo(r.x0 + r.W * 0.12, y);
          g.lineTo(r.x0 + r.W * (0.3 + rnd() * 0.58), y);
          g.stroke();
        }
      } else if (kind === 2) {
        for (let k = 0; k < 60; k++) {
          g.fillStyle = rgba(ink, 0.35 + rnd() * 0.6);
          g.beginPath();
          g.arc(r.x0 + rnd() * r.W, r.y0 + rnd() * r.H, 1 + rnd() * r.W * 0.02, 0, TAU);
          g.fill();
        }
      } else {
        g.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = -Math.PI / 2 + (k * TAU * 2) / 5;
          const x = cx + Math.cos(a) * r.W * 0.28;
          const y = cy + Math.sin(a) * r.W * 0.28;
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.closePath();
        g.stroke();
      }
      g.restore();
      g.fillStyle = rgba(ink, 0.5);
      g.font = `${Math.round(r.W * 0.05)}px system-ui, sans-serif`;
      g.textAlign = 'right';
      g.fillText(String(i + 1), r.x1 - r.W * 0.06, r.y1 - r.W * 0.06);
      g.strokeStyle = rgba('#141416', 0.9);
      g.strokeRect(r.x0 + 0.5, r.y0 + 0.5, r.W - 1, r.H - 1);
    }

    const finishTurn = () => {
      page++;
      c.sound.tone({ freq: 220, to: 160, dur: 0.15, vol: 0.06 });
    };

    const path = (g: CanvasRenderingContext2D, poly: Vec[]) => {
      g.beginPath();
      poly.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
      g.closePath();
    };

    return {
      down(p) {
        // A page still turning (or settling back) is finished at once, so the next one can be grabbed right away.
        if (anim === 'turn') finishTurn();
        anim = 'none';
        C = null;
        const r = rect();
        const pad = c.s * 0.06;
        if (p.x < r.x0 - pad || p.x > r.x1 + pad || p.y < r.y0 - pad || p.y > r.y1 + pad) return;
        let best = corners()[0];
        for (const q of corners()) if (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y)) best = q;
        C = best;
        P = { ...best };
        start = { x: p.x, y: p.y };
        grabbing = true;
        moved = 0;
      },
      move(p) {
        if (!grabbing || !C) return;
        const nx = C.x + (p.x - start.x);
        const ny = C.y + (p.y - start.y);
        moved += Math.hypot(nx - P.x, ny - P.y);
        P = { x: nx, y: ny };
        if (moved > c.s * 0.04 && c.sound.throttle('mekuru-rustle', 60)) {
          moved = 0;
          c.sound.noise({ freq: 3500, q: 0.6, dur: 0.07, vol: 0.05, type: 'highpass' });
        }
      },
      up() {
        if (!grabbing || !C) return;
        grabbing = false;
        const cs = corners();
        const D = cs[(cs.findIndex((q) => q.x === C!.x && q.y === C!.y) + 2) % 4];
        const dx = D.x - C.x;
        const dy = D.y - C.y;
        const prog = ((P.x - C.x) * dx + (P.y - C.y) * dy) / (dx * dx + dy * dy);
        if (prog > 0.3) {
          anim = 'turn';
          target = { x: C.x + dx * 2.3, y: C.y + dy * 2.3 };
          c.sound.noise({ freq: 1500, to: 4500, q: 0.5, dur: 0.28, vol: 0.12, attack: 0.03 });
        } else {
          anim = 'back';
          target = { ...C };
        }
      },
      update(dt) {
        if (anim === 'none' || !C) return;
        P = { x: damp(P.x, target.x, 9, dt), y: damp(P.y, target.y, 9, dt) };
        // A turning page is done once it has (almost) left the paper, not when the corner reaches its far target.
        const gone = anim === 'turn' && Math.hypot(P.x - C.x, P.y - C.y) > Math.hypot(rect().W, rect().H) * 2;
        if (gone || Math.hypot(P.x - target.x, P.y - target.y) < c.s * 0.01) {
          if (anim === 'turn') finishTurn();
          anim = 'none';
          C = null;
        }
      },
      draw(g) {
        const r = rect();
        g.fillStyle = rgba('#000000', 0.4);
        g.fillRect(r.x0 + 6, r.y0 + 10, r.W, r.H);
        drawPage(g, page + 1);
        if (!C || Math.hypot(P.x - C.x, P.y - C.y) < 0.5) {
          drawPage(g, page);
          return;
        }
        const len = Math.hypot(P.x - C.x, P.y - C.y);
        const n = { x: (P.x - C.x) / len, y: (P.y - C.y) / len };
        const M = { x: (C.x + P.x) / 2, y: (C.y + P.y) / 2 };
        const poly = corners();
        const front = clipHalfPlane(poly, M, n, 1);
        const flap = clipHalfPlane(poly, M, n, -1).map((q) => reflect(q, M, n));
        if (front.length > 2) {
          g.save();
          path(g, front);
          g.clip();
          drawPage(g, page);
          // Shade near the fold on the page underneath.
          g.restore();
        }
        g.save();
        g.beginPath();
        g.rect(r.x0, r.y0, r.W, r.H);
        g.clip();
        const sh = g.createLinearGradient(M.x, M.y, M.x + n.x * c.s * 0.08, M.y + n.y * c.s * 0.08);
        sh.addColorStop(0, rgba('#000000', 0.5));
        sh.addColorStop(1, rgba('#000000', 0));
        g.fillStyle = sh;
        const far = 4 * Math.max(r.W, r.H);
        g.beginPath();
        g.moveTo(M.x - n.y * far, M.y + n.x * far);
        g.lineTo(M.x + n.y * far, M.y - n.x * far);
        g.lineTo(M.x + n.y * far + n.x * far, M.y - n.x * far + n.y * far);
        g.lineTo(M.x - n.y * far + n.x * far, M.y + n.x * far + n.y * far);
        g.closePath();
        g.fill();
        g.restore();
        // As the page finishes turning, the folded part fades instead of sweeping across the screen.
        const remain = front.length > 2 ? polygonArea(front) / (r.W * r.H) : 0;
        const fade = Math.min(1, remain * 4);
        if (flap.length > 2 && fade > 0.01) {
          g.save();
          g.globalAlpha = fade;
          g.shadowColor = 'rgba(0,0,0,0.55)';
          g.shadowBlur = 24;
          path(g, flap);
          const back = g.createLinearGradient(M.x, M.y, M.x - n.x * len * 0.5, M.y - n.y * len * 0.5);
          back.addColorStop(0, '#c4c4c0');
          back.addColorStop(1, '#e6e6e2');
          g.fillStyle = back;
          g.fill();
          g.shadowBlur = 0;
          g.strokeStyle = rgba(COLORS.text, 0.25);
          g.stroke();
          g.restore();
        }
      },
    };
  },
};
