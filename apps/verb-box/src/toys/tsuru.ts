// 釣る: hold to lower the hook into the water and move it around; keep it still and a fish comes to bite.
// When the float jerks, pull up quickly to catch it. Too slow and it gets away.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, damp, rand, rgba } from '../engine/lib';

interface Fish {
  x: number;
  y: number;
  dir: number;
  speed: number;
  size: number;
  state: 'swim' | 'come' | 'bite' | 'hooked' | 'flee';
  t: number;
}

const BITE_WINDOW = 1.0; // seconds you have to pull up after a bite
const PULL_SPEED = 0.8; // × c.s per second upward to count as a pull

export const tsuru: ToyDef = {
  hint: '引き上げて釣る',
  create(c) {
    const water = () => c.h * 0.4;
    const bottom = () => c.h * 0.8;
    const rod = () => ({ x: c.w * 0.5, y: c.h * 0.29 });
    let hx = c.w * 0.5;
    let hy = c.h * 0.35;
    let still = 0;
    let caught = 0;
    let show = 0; // fish being lifted out to show it
    let showSize = 0;
    let lastHY = hy;
    const fish: Fish[] = [];
    const spawn = (): Fish => ({ x: rand(0.1, 0.9) * c.w, y: rand(water() + c.s * 0.08, bottom() - c.s * 0.05), dir: Math.random() < 0.5 ? -1 : 1, speed: c.s * rand(0.06, 0.12), size: c.s * rand(0.035, 0.06), state: 'swim', t: rand(1, 4) });
    for (let i = 0; i < 4; i++) fish.push(spawn());

    return {
      update(dt, p) {
        const tx = p.down ? clamp(p.x, c.w * 0.08, c.w * 0.92) : hx;
        const ty = p.down ? clamp(p.y, c.h * 0.31, bottom() - 6) : c.h * 0.33;
        hx = damp(hx, tx, 8, dt);
        hy = damp(hy, ty, 8, dt);
        const vyUp = (lastHY - hy) / Math.max(dt, 1e-4);
        lastHY = hy;
        const inWater = hy > water();
        still = inWater && Math.hypot(p.vx, p.vy) < c.s * 0.3 ? still + dt : 0;
        const hooked = fish.find((f) => f.state === 'hooked' || f.state === 'bite');
        for (const f of fish) {
          f.t -= dt;
          if (f.state === 'swim') {
            f.x += f.dir * f.speed * dt;
            if (f.x < c.w * 0.06 || f.x > c.w * 0.94) f.dir *= -1;
            if (f.t <= 0) {
              f.dir = Math.random() < 0.5 ? -1 : 1;
              f.t = rand(1, 4);
            }
            // a still hook in the water draws one fish in
            if (!hooked && still > 0.5 && !fish.some((o) => o.state === 'come') && Math.random() < dt * 1.5) f.state = 'come';
          } else if (f.state === 'come') {
            const dx = hx - f.x;
            const dy = hy - f.y;
            f.dir = dx < 0 ? -1 : 1;
            const d = Math.hypot(dx, dy) || 1;
            const step = Math.min(d, c.s * 0.35 * dt);
            f.x += (dx / d) * step;
            f.y += (dy / d) * step;
            if (!inWater || still === 0) f.state = 'swim';
            else if (Math.hypot(dx, dy) < f.size * 0.8) {
              f.state = 'bite';
              f.t = BITE_WINDOW;
              c.sound.tone({ freq: 900, to: 500, dur: 0.08, vol: 0.12, type: 'square' });
              c.sound.noise({ freq: 1200, dur: 0.1, vol: 0.08, type: 'bandpass', q: 2 });
            }
          } else if (f.state === 'bite') {
            f.x = hx - f.dir * f.size * 0.7;
            f.y = hy;
            if (vyUp > c.s * PULL_SPEED) {
              f.state = 'hooked';
              c.sound.noise({ freq: 700, dur: 0.3, vol: 0.12, type: 'bandpass', q: 0.8 });
            } else if (f.t <= 0) {
              f.state = 'flee';
              f.t = 1.2;
              c.sound.tone({ freq: 300, to: 180, dur: 0.15, vol: 0.06 });
            }
          } else if (f.state === 'hooked') {
            f.x = hx - f.dir * f.size * 0.2;
            f.y = hy + f.size * 0.6;
            if (hy < water() - c.s * 0.02) {
              // out of the water: caught!
              caught++;
              show = 1.4;
              showSize = f.size;
              [0, 4, 7].forEach((s, i) => c.sound.tone({ freq: 440 * 2 ** (s / 12), dur: 0.4, vol: 0.07, delay: i * 0.07 }));
              Object.assign(f, spawn());
            }
          } else if (f.state === 'flee') {
            f.x += f.dir * f.speed * 4 * dt;
            f.dir = f.dir || 1;
            if (f.t <= 0 || f.x < 0 || f.x > c.w) Object.assign(f, spawn());
          }
        }
        show = Math.max(0, show - dt);
      },
      draw(g) {
        const R = rod();
        const wy = water();
        // water
        const wg = g.createLinearGradient(0, wy, 0, bottom());
        wg.addColorStop(0, rgba('#6a6a6c', 0.5));
        wg.addColorStop(1, rgba('#2e2e31', 0.6));
        g.fillStyle = wg;
        g.fillRect(0, wy, c.w, bottom() - wy);
        // fish (dark shapes under water)
        for (const f of fish) {
          const biting = f.state === 'bite';
          const wig = Math.sin(c.t * (biting ? 30 : 8) + f.x * 0.05) * 0.15;
          g.save();
          g.translate(f.x, f.y);
          g.scale(f.dir, 1);
          g.rotate(f.state === 'hooked' ? -1.2 : wig * 0.3);
          g.fillStyle = f.y < wy ? '#d2d2cd' : rgba('#141416', 0.75);
          g.beginPath();
          g.ellipse(0, 0, f.size, f.size * 0.42, 0, 0, TAU);
          g.fill();
          g.beginPath();
          g.moveTo(-f.size * 0.85, 0);
          g.lineTo(-f.size * 1.4, -f.size * (0.35 + wig));
          g.lineTo(-f.size * 1.4, f.size * (0.35 - wig));
          g.closePath();
          g.fill();
          g.restore();
        }
        // surface line
        g.strokeStyle = rgba('#f0f0ec', 0.6);
        g.lineWidth = 1.5;
        g.beginPath();
        for (let x = 0; x <= c.w; x += 8) {
          const y = wy + Math.sin(x * 0.04 + c.t * 2) * 1.5;
          x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
        // line and float
        g.strokeStyle = rgba('#e4e4e0', 0.8);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(R.x, R.y);
        g.lineTo(hx, hy);
        g.stroke();
        const bite = fish.some((f) => f.state === 'bite');
        if (hy > wy) {
          // float bobs on the surface where the line crosses it
          const t = (wy - R.y) / (hy - R.y);
          const fx = R.x + (hx - R.x) * t;
          const dip = bite ? 6 + Math.sin(c.t * 40) * 3 : Math.sin(c.t * 2) * 1.5;
          g.fillStyle = '#ffffff';
          g.strokeStyle = '#141416';
          g.lineWidth = 1.5;
          g.beginPath();
          g.ellipse(fx, wy - 4 + dip, 5, 8, 0, 0, TAU);
          g.fill();
          g.stroke();
        }
        // hook
        g.strokeStyle = '#e8e8e4';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(hx - 4, hy, 4, 0, Math.PI);
        g.stroke();
        // rod tip
        g.fillStyle = '#e8e8e4';
        g.fillRect(R.x - 3, R.y - 3, 6, 6);
        // catch count
        g.fillStyle = rgba('#e4e4e0', 0.7);
        g.font = '600 14px system-ui, sans-serif';
        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.fillText(`${caught}`, 14, c.h * 0.29);
        if (show > 0) {
          g.globalAlpha = Math.min(1, show * 2);
          g.fillStyle = '#ffffff';
          g.textAlign = 'center';
          g.font = '700 18px system-ui, sans-serif';
          g.fillText(`${Math.round(showSize / c.s * 500)} cm`, hx, hy - 30);
          g.globalAlpha = 1;
        }
      },
    };
  },
};
