// 吹き飛ばす: a dandelion clock. Sweep past it and the seeds come loose and sail off on the wind,
// drifting up and away. When it's bare, a new one grows.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, glow, rand, rgba } from '../engine/lib';

interface Seed {
  a: number; // direction from the head when attached
  on: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
}

const COUNT = 70;
const BLOW = 0.6; // how much your sweep's speed turns into seed speed

export const fukitobasu: ToyDef = {
  hint: 'なぞって吹き飛ばす',
  create(c) {
    const head = () => ({ x: c.w / 2, y: c.h * 0.48 });
    const R = () => c.s * 0.13;
    let seeds: Seed[] = [];
    let regrow = 0;
    const make = () => {
      seeds = Array.from({ length: COUNT }, (_, i) => ({ a: (i / COUNT) * TAU * 7.3 + rand(-0.1, 0.1), on: true, x: 0, y: 0, vx: 0, vy: 0, spin: 0 }));
    };
    make();

    return {
      update(dt, p) {
        const H = head();
        const r = R();
        const sp = Math.hypot(p.vx, p.vy);
        let freed = 0;
        for (const s of seeds) {
          if (s.on) {
            s.x = H.x + Math.cos(s.a) * r * (0.6 + 0.4 * Math.abs(Math.sin(s.a * 3.1)));
            s.y = H.y + Math.sin(s.a) * r * (0.6 + 0.4 * Math.abs(Math.sin(s.a * 3.1)));
            if (p.down && sp > c.s * 0.4 && Math.hypot(s.x - p.x, s.y - p.y) < c.s * 0.12) {
              s.on = false;
              s.vx = p.vx * BLOW * rand(0.5, 1);
              s.vy = p.vy * BLOW * rand(0.5, 1) - c.s * 0.1;
              s.spin = rand(-2, 2);
              freed++;
            }
          } else {
            // parachutes: they slow down fast, then rise on the breeze
            s.vx *= Math.exp(-1.6 * dt);
            s.vy *= Math.exp(-1.6 * dt);
            s.vy -= c.s * 0.05 * dt;
            s.vx += Math.sin(c.t * 0.8 + s.a) * c.s * 0.04 * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
          }
        }
        if (freed && c.sound.throttle('fuki-blow', 60)) c.sound.noise({ freq: 2500 + Math.random() * 1500, q: 0.8, dur: 0.2, vol: Math.min(0.08, freed * 0.01), type: 'bandpass', attack: 0.02 });
        seeds = seeds.filter((s) => s.on || (s.y > -40 && s.x > -40 && s.x < c.w + 40));
        if (!seeds.some((s) => s.on)) {
          regrow += dt;
          if (regrow > 1.5 && !seeds.length) {
            regrow = 0;
            make();
            c.sound.tone({ freq: 600, to: 900, dur: 0.3, vol: 0.04 });
          }
        }
      },
      draw(g) {
        const H = head();
        // stem
        g.strokeStyle = '#141416';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(H.x, H.y);
        g.quadraticCurveTo(H.x + c.s * 0.02, (H.y + c.h * 0.8) / 2, H.x - c.s * 0.01, c.h * 0.8);
        g.stroke();
        g.strokeStyle = '#7a7a7c';
        g.lineWidth = 3;
        g.stroke();
        const anyOn = seeds.some((s) => s.on);
        if (anyOn) {
          g.globalCompositeOperation = 'lighter';
          glow(g, H.x, H.y, R() * 2, COLORS.warm, 0.12);
          g.globalCompositeOperation = 'source-over';
        }
        g.fillStyle = '#8e8e8a';
        g.beginPath();
        g.arc(H.x, H.y, c.s * 0.018, 0, TAU);
        g.fill();
        for (const s of seeds) {
          // a stalk from the seed to a little fluffy star
          const dx = s.on ? Math.cos(s.a) : Math.sin(c.t * 2 + s.spin) * 0.3;
          const dy = s.on ? Math.sin(s.a) : -1;
          const len = c.s * 0.035;
          const bx = s.on ? H.x + (s.x - H.x) * 0.3 : s.x - dx * len;
          const by = s.on ? H.y + (s.y - H.y) * 0.3 : s.y - dy * len;
          g.strokeStyle = rgba('#e4e4e0', 0.5);
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(s.x, s.y);
          g.stroke();
          g.strokeStyle = rgba('#ffffff', 0.75);
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * TAU + s.a;
            g.beginPath();
            g.moveTo(s.x, s.y);
            g.lineTo(s.x + Math.cos(a) * 5, s.y + Math.sin(a) * 5);
            g.stroke();
          }
        }
      },
    };
  },
};
