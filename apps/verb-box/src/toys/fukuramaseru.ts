// 膨らませる: each press is one puff of air. The air comes in during the first moment of a press,
// so short press-and-release, again and again, works best; just holding does little.
// Left alone it slowly shrinks; too much and it pops.
import type { ToyDef } from '../engine/types';
import { COLORS, PALETTE, TAU, glow, rand, rgba } from '../engine/lib';

export const fukuramaseru: ToyDef = {
  hint: '押して膨らませる',
  create(c) {
    let v = 0.1; // amount of air, 1 = pops
    let colorI = 3;
    let popped = false;
    let wait = 0;
    let wob = 0;
    let wv = 0;
    let limit = rand(0.96, 1.04);
    let held = -1; // seconds since this press began (-1 = not pressing)
    const LEAK = 0.05; // air lost per second while not puffing
    const bits: { x: number; y: number; vx: number; vy: number; rot: number; vr: number; a: number; s: number; color: string }[] = [];
    const baseY = () => c.h * 0.76;
    const radius = () => c.s * (0.04 + 0.18 * Math.sqrt(v));

    const pop = () => {
      const r = radius();
      const cy = baseY() - r * 1.12;
      for (let i = 0; i < 46; i++) {
        const a = rand(0, TAU);
        const sp = c.s * rand(0.6, 2.6);
        bits.push({
          x: c.w / 2 + Math.cos(a) * r, y: cy + Math.sin(a) * r * 1.1,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: rand(0, TAU), vr: rand(-12, 12), a: 1, s: c.s * rand(0.008, 0.022),
          color: PALETTE[colorI % PALETTE.length],
        });
      }
      c.sound.noise({ freq: 900, q: 0.5, dur: 0.3, vol: 0.55, type: 'bandpass', attack: 0.001 });
      c.sound.noise({ freq: 4000, dur: 0.12, vol: 0.25, type: 'highpass', attack: 0.001 });
      c.sound.tone({ freq: 110, to: 38, dur: 0.3, vol: 0.4 });
      popped = true;
      wait = 1;
    };

    // One puff: air flow rises, peaks at PUFF_PEAK seconds into the press, then dies off.
    // A press of about 0.2–0.3 s gets most of a puff (PUFF_AIR); holding longer adds nothing.
    const PUFF_AIR = 0.11;
    const PUFF_PEAK = 0.11;
    const flow = (t: number) => (PUFF_AIR / (PUFF_PEAK * Math.E)) * (t / PUFF_PEAK) * Math.exp(1 - t / PUFF_PEAK);

    return {
      down() {
        held = 0;
        if (popped) return;
        wv += 1.2; // a little bump with each puff
        c.sound.noise({ freq: 1600 + v * 2400, q: 1.2, dur: 0.18, vol: 0.06 + v * 0.03, attack: 0.02 });
      },
      up() {
        held = -1;
      },
      update(dt, p) {
        if (held >= 0) held += dt;
        if (!p.down) held = -1;
        const rate = held >= 0 ? flow(held) : 0;
        if (popped) {
          wait -= dt;
          if (wait <= 0) {
            popped = false;
            v = 0.1;
            colorI++;
            limit = rand(0.96, 1.04);
            wob = -0.4;
            wv = 0;
            c.sound.tone({ freq: 500, to: 800, dur: 0.12, vol: 0.05 });
          }
        } else if (rate > 0.02) {
          v += dt * rate * (1 - v * 0.35);
          if (c.sound.throttle('fuku-hiss', 85)) {
            c.sound.noise({ freq: 1800 + v * 2600, q: 1.5, dur: 0.1, vol: 0.04 + v * 0.03, attack: 0.02 });
          }
          if (v > 0.78 && c.sound.throttle('fuku-creak', rand(140, 320))) {
            c.sound.tone({ freq: rand(700, 1300), to: rand(600, 1500), dur: 0.08, vol: 0.03 + (v - 0.78) * 0.2, type: 'triangle' });
          }
          if (v >= limit) pop();
        } else if (v > 0.1) {
          v = Math.max(0.1, v - dt * LEAK);
          if (c.sound.throttle('fuku-leak', 240)) c.sound.noise({ freq: 700, q: 3, dur: 0.22, vol: 0.012, attack: 0.08 });
        }
        wv += -wob * 140 * dt;
        wv *= Math.exp(-6 * dt);
        wob += wv * dt;
        for (const b of bits) {
          b.vy += c.s * 1.5 * dt;
          b.vx *= Math.exp(-2 * dt);
          b.vy *= Math.exp(-2 * dt);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.rot += b.vr * dt;
          b.a -= dt * 0.7;
        }
        for (let i = bits.length - 1; i >= 0; i--) if (bits[i].a <= 0) bits.splice(i, 1);
      },
      draw(g, c2) {
        const color = PALETTE[colorI % PALETTE.length];
        for (const b of bits) {
          g.save();
          g.translate(b.x, b.y);
          g.rotate(b.rot);
          g.fillStyle = rgba(b.color, b.a * 0.8);
          g.fillRect(-b.s, -b.s * 0.4, b.s * 2, b.s * 0.8);
          g.restore();
        }
        if (popped) return;
        const tension = Math.max(0, v - 0.82) / 0.2;
        const r = radius() * (1 + wob * 0.25);
        const jx = rand(-1, 1) * tension * c.s * 0.004;
        const x = c.w / 2 + jx + Math.sin(c2.t * 0.9) * c.s * 0.01;
        const y = baseY() - r * 1.12;
        // string
        g.strokeStyle = rgba(COLORS.text, 0.3);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, y + r * 1.12);
        const ty = c.h * 0.96;
        g.bezierCurveTo(x + c.s * 0.04 * Math.sin(c2.t * 1.3), (y + ty) / 2, x - c.s * 0.04, ty - c.s * 0.1, c.w / 2, ty);
        g.stroke();
        g.globalCompositeOperation = 'lighter';
        glow(g, x, y, r * 2, color, 0.14 + v * 0.18);
        g.globalCompositeOperation = 'source-over';
        // body: gets thinner (more see-through) as it grows
        const body = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.05, x, y, r * 1.2);
        body.addColorStop(0, rgba('#ffffff', 0.85));
        body.addColorStop(0.25, rgba(color, 0.95 - v * 0.35));
        body.addColorStop(1, rgba(color, 0.55 - v * 0.3));
        g.fillStyle = body;
        g.beginPath();
        g.ellipse(x, y, r, r * 1.12, 0, 0, TAU);
        g.fill();
        g.fillStyle = rgba(color, 0.9);
        g.beginPath();
        g.moveTo(x, y + r * 1.1);
        g.lineTo(x - r * 0.08 - 3, y + r * 1.12 + 7);
        g.lineTo(x + r * 0.08 + 3, y + r * 1.12 + 7);
        g.closePath();
        g.fill();
        g.fillStyle = rgba('#ffffff', 0.35);
        g.beginPath();
        g.ellipse(x - r * 0.38, y - r * 0.5, r * 0.12, r * 0.24, -0.5, 0, TAU);
        g.fill();
      },
    };
  },
};
