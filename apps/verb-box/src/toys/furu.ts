// 振る: grab the jar and shake it; the beads inside rattle against the glass and each other.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, damp, rand } from '../engine/lib';

interface Bead {
  x: number; // relative to the jar's centre
  y: number;
  vx: number;
  vy: number;
  r: number;
  tone: number;
}

export const furu: ToyDef = {
  hint: 'つかんで振る',
  create(c) {
    const W = () => c.s * 0.24;
    const H = () => c.s * 0.34;
    const homeX = () => c.w / 2;
    const homeY = () => c.h * 0.55;
    let jx = homeX();
    let jy = homeY();
    let jvx = 0;
    let jvy = 0;
    let tilt = 0;
    let held = false;
    let ox = 0;
    let oy = 0;
    let tx = jx;
    let ty = jy;
    const beads: Bead[] = [];
    for (let i = 0; i < 38; i++) {
      beads.push({ x: rand(-0.4, 0.4) * W(), y: rand(0, 0.4) * H(), vx: 0, vy: 0, r: c.s * rand(0.011, 0.018), tone: rand(0, 1) });
    }

    return {
      down(p) {
        if (Math.abs(p.x - jx) > W() * 0.8 || Math.abs(p.y - jy) > H() * 0.75) return;
        held = true;
        ox = jx - p.x;
        oy = jy - p.y;
      },
      move(p) {
        if (!held) return;
        tx = clamp(p.x + ox, W(), c.w - W());
        ty = clamp(p.y + oy, c.h * 0.25 + H() / 2, c.h * 0.8 - H() / 2);
      },
      up() {
        held = false;
      },
      update(dt) {
        if (!held) {
          tx = homeX();
          ty = homeY();
        }
        const px0 = jx;
        const py0 = jy;
        jx = damp(jx, tx, held ? 30 : 6, dt);
        jy = damp(jy, ty, held ? 30 : 6, dt);
        const nvx = (jx - px0) / Math.max(dt, 1e-4);
        const nvy = (jy - py0) / Math.max(dt, 1e-4);
        // The jar's acceleration pushes the beads the other way (they lag behind).
        const ax = (nvx - jvx) / Math.max(dt, 1e-4);
        const ay = (nvy - jvy) / Math.max(dt, 1e-4);
        jvx = nvx;
        jvy = nvy;
        tilt = damp(tilt, clamp(jvx / (c.s * 12), -0.25, 0.25), 10, dt);
        const hw = W() / 2 - c.s * 0.012;
        const hh = H() / 2 - c.s * 0.012;
        const g = c.s * 2.4;
        let hits = 0;
        let hardest = 0;
        for (const b of beads) {
          b.vx += clamp(-ax, -c.s * 60, c.s * 60) * dt;
          b.vy += (g + clamp(-ay, -c.s * 60, c.s * 60)) * dt;
          b.vx *= Math.exp(-0.8 * dt);
          b.vy *= Math.exp(-0.8 * dt);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          const wall = (v: number) => {
            if (Math.abs(v) > c.s * 0.4) {
              hits++;
              hardest = Math.max(hardest, Math.abs(v));
            }
            return -v * 0.45;
          };
          if (b.x < -hw + b.r) { b.x = -hw + b.r; b.vx = wall(b.vx); }
          if (b.x > hw - b.r) { b.x = hw - b.r; b.vx = wall(b.vx); }
          if (b.y < -hh + b.r) { b.y = -hh + b.r; b.vy = wall(b.vy); }
          if (b.y > hh - b.r) { b.y = hh - b.r; b.vy = wall(b.vy); b.vx *= 0.96; }
        }
        for (let i = 0; i < beads.length; i++) {
          for (let j = i + 1; j < beads.length; j++) {
            const a = beads[i];
            const b = beads[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy);
            const min = a.r + b.r;
            if (d >= min || d === 0) continue;
            const nx = dx / d;
            const ny = dy / d;
            const ov = (min - d) / 2;
            a.x -= nx * ov;
            a.y -= ny * ov;
            b.x += nx * ov;
            b.y += ny * ov;
            const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (rv < 0) {
              a.vx += nx * rv * 0.7;
              a.vy += ny * rv * 0.7;
              b.vx -= nx * rv * 0.7;
              b.vy -= ny * rv * 0.7;
              if (-rv > c.s * 0.6) hits++;
            }
          }
        }
        // Rattle: a short bright tick for each burst of hits.
        if (hits > 0 && c.sound.throttle('furu-rattle', 35)) {
          const k = clamp(hardest / (c.s * 4), 0.2, 1);
          c.sound.noise({ freq: rand(3500, 6500), q: 4, dur: 0.04, vol: Math.min(0.12, 0.02 + hits * 0.008) * k, type: 'bandpass', attack: 0.001 });
          if (Math.random() < 0.5) c.sound.tone({ freq: rand(2200, 3600), dur: 0.05, vol: 0.02 * k, type: 'sine' });
        }
      },
      draw(g) {
        const w = W();
        const h = H();
        g.save();
        g.translate(jx, jy);
        g.rotate(tilt);
        // beads
        for (const b of beads) {
          const v = Math.round(150 + b.tone * 100);
          g.fillStyle = `rgb(${v},${v},${v - 4})`;
          g.beginPath();
          g.arc(b.x, b.y, b.r, 0, TAU);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.6)';
          g.beginPath();
          g.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.3, 0, TAU);
          g.fill();
        }
        // glass
        g.strokeStyle = 'rgba(228,228,224,0.75)';
        g.lineWidth = 2.5;
        g.beginPath();
        g.roundRect(-w / 2, -h / 2, w, h, w * 0.12);
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.05)';
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.fillRect(-w / 2 + w * 0.1, -h / 2 + h * 0.08, w * 0.06, h * 0.6);
        // lid (a block)
        g.fillStyle = '#141416';
        g.fillRect(-w * 0.42, -h / 2 - h * 0.1, w * 0.84, h * 0.11);
        g.fillStyle = '#3a3a3d';
        g.fillRect(-w * 0.42 + 2, -h / 2 - h * 0.1 + 2, w * 0.84 - 4, h * 0.11 - 4);
        g.fillStyle = '#505054';
        g.fillRect(-w * 0.42 + 2, -h / 2 - h * 0.1 + 2, w * 0.84 - 4, 3);
        g.restore();
      },
    };
  },
};
