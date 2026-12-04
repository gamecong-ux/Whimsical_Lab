// 投げる: grab the stone and flick it; it flies in an arc. Hit the hanging targets to make them ring.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, glow, note, rgba } from '../engine/lib';

interface Target {
  u: number; // position as fractions of the screen
  v: number;
  swing: number; // angle
  sv: number;
  lit: number;
  step: number; // its note
}

export const nageru: ToyDef = {
  hint: 'はじいて投げる',
  create(c) {
    const R = () => c.s * 0.028;
    const TR = () => c.s * 0.045;
    const floor = () => c.h * 0.8;
    const home = () => ({ x: c.w * 0.16, y: floor() - c.s * 0.12 });
    let x = home().x;
    let y = home().y;
    let vx = 0;
    let vy = 0;
    let state: 'ready' | 'held' | 'flying' | 'gone' = 'ready';
    let wait = 0;
    let fade = 1;
    let hits = 0;
    const trail: { x: number; y: number; a: number }[] = [];
    const targets: Target[] = [
      { u: 0.62, v: 0.4, swing: 0, sv: 0, lit: 0, step: 7 },
      { u: 0.78, v: 0.56, swing: 0, sv: 0, lit: 0, step: 9 },
      { u: 0.9, v: 0.34, swing: 0, sv: 0, lit: 0, step: 11 },
    ];
    const tpos = (t: Target) => {
      const ax = c.w * t.u;
      const ay = c.h * t.v - c.s * 0.14; // hanging point
      const L = c.s * 0.14;
      return { ax, ay, x: ax + Math.sin(t.swing) * L, y: ay + Math.cos(t.swing) * L };
    };

    return {
      down(p) {
        if (state !== 'ready' || Math.hypot(p.x - x, p.y - y) > c.s * 0.09) return;
        state = 'held';
      },
      move(p) {
        if (state !== 'held') return;
        x = clamp(p.x, R(), c.w - R());
        y = clamp(p.y, R(), floor() - R());
      },
      up(p) {
        if (state !== 'held') return;
        vx = clamp(p.vx, -c.s * 5, c.s * 5);
        vy = clamp(p.vy, -c.s * 5, c.s * 5);
        state = 'flying';
        const sp = Math.hypot(vx, vy) / c.s;
        if (sp > 0.5) c.sound.noise({ freq: 900 + sp * 300, q: 0.8, dur: 0.18, vol: Math.min(0.1, sp * 0.03), type: 'bandpass', attack: 0.01 });
      },
      update(dt) {
        if (state === 'flying') {
          vy += c.s * 2.4 * dt;
          x += vx * dt;
          y += vy * dt;
          trail.push({ x, y, a: 0.5 });
          for (const t of targets) {
            const tp = tpos(t);
            if (t.lit < 0.5 && Math.hypot(tp.x - x, tp.y - y) < R() + TR()) {
              t.sv += clamp(vx / (c.s * 0.8), -4, 4);
              t.lit = 1;
              hits++;
              [0, 2, 4].forEach((k, i) => c.sound.tone({ freq: note(t.step + k, 220), dur: 0.9, vol: 0.07, delay: i * 0.05 }));
              vx *= -0.3;
              vy *= 0.3;
            }
          }
          if (y > floor() - R()) {
            y = floor() - R();
            if (Math.abs(vy) > c.s * 0.3) c.sound.tone({ freq: 140, to: 80, dur: 0.12, vol: clamp(vy / (c.s * 12), 0.02, 0.12) });
            vy = -vy * 0.35;
            vx *= 0.7;
            if (Math.abs(vy) < c.s * 0.2) {
              state = 'gone';
              wait = 0.8;
            }
          }
          if (x < -c.s * 0.3 || x > c.w + c.s * 0.3) {
            state = 'gone';
            wait = 0.4;
          }
        } else if (state === 'gone') {
          wait -= dt;
          fade = Math.max(0, fade - dt * 3);
          if (wait <= 0) {
            ({ x, y } = home());
            vx = vy = 0;
            state = 'ready';
            fade = 0;
          }
        }
        if (state === 'ready' && fade < 1) fade = Math.min(1, fade + dt * 3);
        for (const t of targets) {
          t.sv += -Math.sin(t.swing) * 9 * dt;
          t.sv *= Math.exp(-0.9 * dt);
          t.swing += t.sv * dt;
          t.lit = Math.max(0, t.lit - dt * 0.8);
        }
        for (const tr of trail) tr.a -= dt * 1.8;
        while (trail.length && trail[0].a <= 0) trail.shift();
      },
      draw(g) {
        const fy = floor();
        g.fillStyle = rgba(COLORS.text, 0.3);
        g.fillRect(0, fy, c.w, 1);
        // the throwing spot
        const h = home();
        g.strokeStyle = rgba(COLORS.text, 0.2);
        g.setLineDash([3, 5]);
        g.beginPath();
        g.arc(h.x, h.y, c.s * 0.06, 0, TAU);
        g.stroke();
        g.setLineDash([]);
        for (const t of targets) {
          const tp = tpos(t);
          g.strokeStyle = rgba(COLORS.text, 0.4);
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(tp.ax, 0);
          g.lineTo(tp.ax, tp.ay);
          g.lineTo(tp.x, tp.y);
          g.stroke();
          if (t.lit > 0) {
            g.globalCompositeOperation = 'lighter';
            glow(g, tp.x, tp.y, TR() * 4, COLORS.warm, 0.5 * t.lit);
            g.globalCompositeOperation = 'source-over';
          }
          g.fillStyle = t.lit > 0.05 ? '#ffffff' : '#3a3a3d';
          g.strokeStyle = '#e4e4e0';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(tp.x, tp.y, TR(), 0, TAU);
          g.fill();
          g.stroke();
          g.fillStyle = t.lit > 0.05 ? '#141416' : '#e4e4e0';
          g.beginPath();
          g.arc(tp.x, tp.y, TR() * 0.3, 0, TAU);
          g.fill();
        }
        for (const tr of trail) {
          g.fillStyle = rgba('#ffffff', tr.a * 0.5);
          g.fillRect(tr.x - 1.5, tr.y - 1.5, 3, 3);
        }
        // the stone
        g.save();
        g.globalAlpha = fade;
        g.fillStyle = '#d6d6d1';
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(x, y, R() * 1.15, R() * 0.9, 0, 0, TAU);
        g.fill();
        g.stroke();
        g.restore();
        if (state === 'held') {
          g.strokeStyle = rgba('#ffffff', 0.5);
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(x, y, R() * 2, 0, TAU);
          g.stroke();
        }
        if (hits > 0) {
          g.fillStyle = rgba(COLORS.text, 0.5);
          g.font = '700 13px system-ui, sans-serif';
          g.textAlign = 'left';
          g.fillText(`HIT ${hits}`, c.w * 0.06, fy + 22);
        }
      },
    };
  },
};
