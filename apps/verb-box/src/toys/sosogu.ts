// 注ぐ: press and drag to the right to tilt the glass; once the water reaches the rim it pours
// into the glass below, which fills up with a rising "glug" sound. When the top glass is empty, both reset.
import type { ToyDef } from '../engine/types';
import { clamp, damp, rgba } from '../engine/lib';
import { clipHalfPlane, polygonArea, type Vec } from '../engine/geom';

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const MAX_TILT = 2.1; // radians (about 120°)

export const sosogu: ToyDef = {
  hint: '傾けて注ぐ',
  create(c) {
    let tilt = 0;
    let target = 0;
    let held = false;
    let pressX = 0;
    let water = 0.85; // top glass, fraction of its volume
    let level = 0; // bottom glass, 0..1
    let empty = 0; // seconds the top glass has been empty
    let refill = 0;
    let carry = 0;
    const drops: Drop[] = [];

    const gw = () => c.s * 0.15;
    const gh = () => c.s * 0.24;
    const gx = () => c.w * 0.36;
    const gy = () => c.h * 0.42;
    const cup = () => {
      const w = c.s * 0.24;
      const h = c.s * 0.24;
      const x = Math.min(gx() + c.s * 0.16, c.w - w * 0.6);
      return { x0: x - w / 2, x1: x + w / 2, top: c.h * 0.8 - h, bottom: c.h * 0.8, w, h };
    };
    const glassPoly = (): Vec[] => {
      const w = gw() / 2;
      const h = gh() / 2;
      const co = Math.cos(tilt);
      const si = Math.sin(tilt);
      return [{ x: -w, y: -h }, { x: w, y: -h }, { x: w, y: h }, { x: -w, y: h }].map((q) => ({
        x: gx() + q.x * co - q.y * si,
        y: gy() + q.x * si + q.y * co,
      }));
    };
    // The water: the part of the glass below a level line holding the right amount.
    const waterAt = (poly: Vec[], amount: number) => {
      const full = gw() * gh();
      let lo = Math.min(...poly.map((q) => q.y));
      let hi = Math.max(...poly.map((q) => q.y));
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        const a = polygonArea(clipHalfPlane(poly, { x: 0, y: mid }, { x: 0, y: 1 }, 1)) / full;
        if (a > amount) lo = mid;
        else hi = mid;
      }
      return { y: (lo + hi) / 2, poly: clipHalfPlane(poly, { x: 0, y: (lo + hi) / 2 }, { x: 0, y: 1 }, 1) };
    };

    return {
      down(p) {
        if (refill > 0) return;
        held = true;
        pressX = p.x;
      },
      move(p) {
        if (held) target = clamp((p.x - pressX) / (c.s * 0.4), 0, 1) * MAX_TILT;
      },
      up() {
        held = false;
        target = 0;
      },
      update(dt) {
        tilt = damp(tilt, target, 7, dt);
        const poly = glassPoly();
        const lip = poly[1]; // top-right corner: the rim it pours over
        const full = gw() * gh();
        // How much the tilted glass can still hold: everything below the rim.
        const hold = polygonArea(clipHalfPlane(poly, { x: 0, y: lip.y }, { x: 0, y: 1 }, 1)) / full;
        if (water > hold && tilt > 0.05) {
          const out = Math.min(water - hold, dt * 0.5);
          water -= out;
          carry += out * 520;
          const dir = { x: Math.cos(tilt), y: Math.sin(tilt) };
          while (carry >= 1) {
            carry -= 1;
            drops.push({ x: lip.x + Math.random() * 3, y: lip.y, vx: Math.max(0.15, dir.x) * c.s * 0.25 + (Math.random() - 0.5) * 8, vy: dir.y * c.s * 0.25 });
          }
          if (c.sound.throttle('sosogu-stream', 70)) c.sound.noise({ freq: 900 + Math.random() * 400, q: 0.8, dur: 0.12, vol: 0.05, type: 'bandpass', attack: 0.02 });
        }
        const cp = cup();
        const surface = cp.bottom - level * cp.h;
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.vy += c.s * 2.6 * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          const inCup = d.x > cp.x0 + 3 && d.x < cp.x1 - 3;
          if (inCup && d.y > surface && level < 1) {
            drops.splice(i, 1);
            level = Math.min(1, level + 1 / 520);
            // The filling sound rises as the glass fills.
            if (c.sound.throttle('sosogu-glug', 55)) c.sound.tone({ freq: 260 + level * 700, dur: 0.06, vol: 0.05, type: 'sine' });
          } else if (d.y > cp.bottom) {
            drops.splice(i, 1);
            if (c.sound.throttle('sosogu-splash', 90)) c.sound.noise({ freq: 2500, dur: 0.05, vol: 0.03, type: 'highpass' });
          }
        }
        // Empty for a moment: refill the top glass, empty the bottom one.
        if (water < 0.02 && !held && !drops.length) empty += dt;
        else empty = 0;
        if (empty > 1 && refill <= 0) {
          refill = 1;
          c.sound.tone({ freq: 400, to: 600, dur: 0.3, vol: 0.04 });
        }
        if (refill > 0) {
          refill -= dt;
          water = damp(water, 0.85, 4, dt);
          level = damp(level, 0, 4, dt);
          if (refill <= 0) {
            water = 0.85;
            level = 0;
          }
        }
      },
      draw(g) {
        const poly = glassPoly();
        const wtr = waterAt(poly, water);
        const path = (pts: Vec[]) => {
          g.beginPath();
          pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
          g.closePath();
        };
        // top glass water
        if (wtr.poly.length > 2 && water > 0.002) {
          path(wtr.poly);
          g.fillStyle = rgba('#d6d6d1', 0.75);
          g.fill();
        }
        // top glass (open at the top edge)
        g.strokeStyle = rgba('#f0f0ec', 0.85);
        g.lineWidth = 2.5;
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(poly[0].x, poly[0].y);
        g.lineTo(poly[3].x, poly[3].y);
        g.lineTo(poly[2].x, poly[2].y);
        g.lineTo(poly[1].x, poly[1].y);
        g.stroke();
        // drops
        g.fillStyle = rgba('#e4e4e0', 0.85);
        for (const d of drops) g.fillRect(d.x - 1.5, d.y - 1.5, 3, 3);
        // bottom glass
        const cp = cup();
        const sy = cp.bottom - level * cp.h;
        if (level > 0.002) {
          g.fillStyle = rgba('#d6d6d1', 0.75);
          g.beginPath();
          g.moveTo(cp.x0, cp.bottom);
          for (let i = 0; i <= 12; i++) {
            const x = cp.x0 + (cp.w * i) / 12;
            g.lineTo(x, sy + Math.sin(i * 1.3 + c.t * 8) * Math.min(2, drops.length * 0.05));
          }
          g.lineTo(cp.x1, cp.bottom);
          g.closePath();
          g.fill();
        }
        g.strokeStyle = rgba('#f0f0ec', 0.85);
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(cp.x0, cp.top);
        g.lineTo(cp.x0, cp.bottom);
        g.lineTo(cp.x1, cp.bottom);
        g.lineTo(cp.x1, cp.top);
        g.stroke();
        g.fillStyle = rgba('#e4e4e0', 0.3);
        g.fillRect(0, cp.bottom, c.w, 1);
      },
    };
  },
};
