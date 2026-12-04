// 垂らす: a spoon full of honey. Hold to tip it; honey gathers at the tip, stretches into a thread,
// and drops, piling up in a little coil below. Let go to level the spoon and stop.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, damp, glow, rgba } from '../engine/lib';

interface Blob {
  x: number;
  y: number;
  vy: number;
  r: number;
}

const DRIP_RATE = 0.8; // how fast the drop at the tip grows while tipped

export const tarasu: ToyDef = {
  hint: '傾けて垂らす',
  create(c) {
    const pivot = () => ({ x: c.w * 0.4, y: c.h * 0.4 });
    const spoonLen = () => c.s * 0.3;
    const floor = () => c.h * 0.78;
    let tilt = 0;
    let honey = 1; // in the spoon
    let drop = 0; // size of the drop hanging at the tip (0..1)
    let thread = 0; // how far the hanging drop has stretched down, px
    const falling: Blob[] = [];
    let pile = 0;
    let refill = 0;

    const tip = () => {
      const P = pivot();
      return { x: P.x + Math.cos(tilt * 0.6) * spoonLen(), y: P.y + Math.sin(tilt * 0.6) * spoonLen() };
    };

    return {
      update(dt, p) {
        tilt = damp(tilt, p.down && honey > 0 ? 1 : 0, 4, dt);
        if (tilt > 0.5 && honey > 0) {
          const flow = Math.min(honey, DRIP_RATE * dt * (tilt - 0.5) * 2);
          honey -= flow * 0.25;
          drop += flow;
        }
        // the drop sags under its own weight; big enough and it lets go
        thread = damp(thread, drop * c.s * 0.2, 2.5, dt);
        if (drop > 0.55 && thread > c.s * 0.09) {
          const T = tip();
          falling.push({ x: T.x, y: T.y + thread, vy: c.s * 0.2, r: c.s * 0.012 * (0.6 + drop) });
          drop = 0.05;
          thread *= 0.3;
          c.sound.tone({ freq: 700, to: 400, dur: 0.06, vol: 0.04 });
        }
        if (tilt < 0.3) drop = Math.max(0, drop - dt * 0.5); // level: the drop pulls back into the spoon
        for (let i = falling.length - 1; i >= 0; i--) {
          const b = falling[i];
          b.vy += c.s * 2.2 * dt;
          b.y += b.vy * dt;
          const top = floor() - pile * c.s * 0.12;
          if (b.y > top) {
            falling.splice(i, 1);
            pile = Math.min(1, pile + 0.05);
            c.sound.noise({ freq: 300, dur: 0.12, vol: 0.06, type: 'lowpass', attack: 0.01 });
          }
        }
        // empty spoon: after a pause the jar refills it and the pile is cleared
        if (honey <= 0.02 && !p.down) refill += dt;
        else refill = 0;
        if (refill > 1.5) {
          honey = 1;
          pile = 0;
          refill = 0;
          c.sound.tone({ freq: 400, to: 600, dur: 0.25, vol: 0.04 });
        }
        honey = clamp(honey, 0, 1);
      },
      draw(g) {
        const P = pivot();
        const T = tip();
        const L = spoonLen();
        const a = tilt * 0.6;
        // pile on the plate
        const fy = floor();
        g.fillStyle = rgba('#e4e4e0', 0.3);
        g.fillRect(c.w * 0.15, fy, c.w * 0.7, 1);
        if (pile > 0) {
          const ph = pile * c.s * 0.12;
          const pw = c.s * (0.05 + pile * 0.12);
          g.globalCompositeOperation = 'lighter';
          glow(g, T.x, fy - ph / 2, pw * 1.5, COLORS.warm, 0.1);
          g.globalCompositeOperation = 'source-over';
          g.fillStyle = '#d6d6d1';
          g.strokeStyle = '#141416';
          g.lineWidth = 2;
          g.beginPath();
          g.ellipse(T.x, fy, pw, ph, 0, Math.PI, TAU);
          g.fill();
          g.stroke();
          // coil lines
          g.strokeStyle = rgba('#141416', 0.25);
          g.lineWidth = 1;
          for (let k = 1; k < 4; k++) {
            g.beginPath();
            g.ellipse(T.x, fy, pw * (1 - k * 0.2), ph * (1 - k * 0.22), 0, Math.PI, TAU);
            g.stroke();
          }
        }
        // falling drops
        g.fillStyle = '#e8e8e4';
        for (const b of falling) {
          g.beginPath();
          g.ellipse(b.x, b.y, b.r * 0.8, b.r * 1.3, 0, 0, TAU);
          g.fill();
        }
        // the hanging drop and its thread
        if (drop > 0.02) {
          const dy = T.y + thread;
          g.strokeStyle = '#e8e8e4';
          g.lineWidth = Math.max(1, 4 - thread * 0.03);
          g.beginPath();
          g.moveTo(T.x, T.y);
          g.lineTo(T.x, dy);
          g.stroke();
          g.fillStyle = '#e8e8e4';
          g.beginPath();
          g.arc(T.x, dy, c.s * 0.012 * (0.5 + drop), 0, TAU);
          g.fill();
        }
        // spoon: handle + bowl, tipped around the pivot
        g.save();
        g.translate(P.x, P.y);
        g.rotate(a);
        g.strokeStyle = '#141416';
        g.lineWidth = 9;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-L * 0.3, 0);
        g.lineTo(L * 0.55, 0);
        g.stroke();
        g.strokeStyle = '#c8c8c4';
        g.lineWidth = 5;
        g.stroke();
        g.lineCap = 'butt';
        g.fillStyle = '#c8c8c4';
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(L * 0.78, 0, L * 0.24, L * 0.11, 0, 0, TAU);
        g.fill();
        g.stroke();
        if (honey > 0.02) {
          g.fillStyle = '#efefea';
          g.beginPath();
          g.ellipse(L * 0.78, 0, L * 0.2 * Math.sqrt(honey), L * 0.08 * Math.sqrt(honey), 0, 0, TAU);
          g.fill();
        }
        g.restore();
        // a handle to hold: the pivot dot
        g.fillStyle = '#e8e8e4';
        g.beginPath();
        g.arc(P.x, P.y, 5, 0, TAU);
        g.fill();
      },
    };
  },
};
