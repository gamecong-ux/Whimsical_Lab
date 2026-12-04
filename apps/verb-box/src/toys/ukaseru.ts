// 浮かせる: press to blow air up from the floor under your finger; the light balls rise and hover on the air.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, damp, glow, rand, rgba } from '../engine/lib';

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

const LIFT = 2.2; // air push strength, × gravity at the floor

export const ukaseru: ToyDef = {
  hint: '風を当てて浮かせる',
  create(c) {
    const floor = () => c.h * 0.8;
    const ceil = () => c.h * 0.3;
    const balls: Ball[] = [0.035, 0.028, 0.042].map((k, i) => ({ x: c.w * (0.35 + i * 0.15), y: c.h * 0.8 - c.s * k, vx: 0, vy: 0, r: c.s * k }));
    let fanX = c.w / 2;
    let power = 0;
    const wisps: { x: number; y: number; life: number }[] = [];

    return {
      update(dt, p) {
        const on = p.down;
        if (on) fanX = damp(fanX, clamp(p.x, c.w * 0.08, c.w * 0.92), 12, dt);
        power = damp(power, on ? 1 : 0, on ? 6 : 3, dt);
        const g = c.s * 2.2;
        const width = c.s * 0.09;
        const H = floor() - ceil();
        for (const b of balls) {
          b.vy += g * dt;
          // The air column: strongest near the floor and the middle of the jet.
          const off = (b.x - fanX) / width;
          const height = clamp((floor() - b.y) / H, 0, 1);
          const push = power * Math.exp(-off * off) * (1 - height * 0.85) * LIFT * g;
          b.vy -= push * dt * (0.04 / (b.r / c.s));
          // air flowing around pulls a hovering ball back toward the middle of the jet
          b.vx += -off * power * Math.exp(-off * off) * c.s * 1.5 * dt;
          b.vx *= Math.exp(-1.2 * dt);
          b.vy *= Math.exp(-0.6 * dt);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.y > floor() - b.r) {
            if (b.vy > c.s * 0.3 && c.sound.throttle('ukaseru-land', 60)) c.sound.tone({ freq: 300 + 3000 * (0.03 / (b.r / c.s)) * 0.1, to: 200, dur: 0.08, vol: Math.min(0.12, b.vy / (c.s * 10)), type: 'triangle' });
            b.y = floor() - b.r;
            b.vy = -b.vy * 0.35;
            b.vx *= 0.9;
          }
          if (b.y < ceil() + b.r) {
            b.y = ceil() + b.r;
            b.vy = Math.abs(b.vy) * 0.3;
          }
          if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
          if (b.x > c.w - b.r) { b.x = c.w - b.r; b.vx = -Math.abs(b.vx); }
        }
        for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i];
          const b = balls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          const o = a.r + b.r - d;
          if (o > 0) {
            a.x -= (dx / d) * o * 0.5;
            a.y -= (dy / d) * o * 0.5;
            b.x += (dx / d) * o * 0.5;
            b.y += (dy / d) * o * 0.5;
            const rv = (b.vx - a.vx) * (dx / d) + (b.vy - a.vy) * (dy / d);
            if (rv < 0) {
              a.vx += (rv * dx) / d * 0.8;
              a.vy += (rv * dy) / d * 0.8;
              b.vx -= (rv * dx) / d * 0.8;
              b.vy -= (rv * dy) / d * 0.8;
            }
          }
        }
        if (power > 0.05) {
          if (Math.random() < power * dt * 30) wisps.push({ x: fanX + rand(-1, 1) * c.s * 0.05, y: floor(), life: 1 });
          if (c.sound.throttle('ukaseru-air', 100)) c.sound.noise({ freq: 600 + power * 300, q: 0.6, dur: 0.14, vol: 0.04 * power, type: 'lowpass', attack: 0.04 });
        }
        for (let i = wisps.length - 1; i >= 0; i--) {
          const w = wisps[i];
          w.y -= c.s * 1.1 * dt * (0.5 + w.life);
          w.life -= dt * 1.2;
          if (w.life <= 0) wisps.splice(i, 1);
        }
      },
      draw(g) {
        const fy = floor();
        g.fillStyle = rgba('#e4e4e0', 0.3);
        g.fillRect(0, fy, c.w, 1);
        // the air jet
        if (power > 0.02) {
          const jet = g.createLinearGradient(0, fy, 0, ceil());
          jet.addColorStop(0, rgba('#e4e4e0', 0.12 * power));
          jet.addColorStop(1, rgba('#e4e4e0', 0));
          g.fillStyle = jet;
          g.fillRect(fanX - c.s * 0.09, ceil(), c.s * 0.18, fy - ceil());
        }
        g.strokeStyle = rgba('#e4e4e0', 0.35);
        g.lineWidth = 1.5;
        for (const w of wisps) {
          g.globalAlpha = w.life * power;
          g.beginPath();
          g.moveTo(w.x, w.y);
          g.lineTo(w.x + Math.sin(w.y * 0.05) * 3, w.y - c.s * 0.04);
          g.stroke();
        }
        g.globalAlpha = 1;
        // vent in the floor
        g.fillStyle = '#141416';
        g.fillRect(fanX - c.s * 0.07, fy - 3, c.s * 0.14, 8);
        g.fillStyle = power > 0.1 ? '#e8e8e4' : '#505054';
        for (let k = -2; k <= 2; k++) g.fillRect(fanX + k * c.s * 0.025 - 2, fy - 1, 4, 4);
        for (const b of balls) {
          // shadow on the floor shrinks as it floats
          const hgt = clamp((fy - b.y) / (fy - ceil()), 0, 1);
          g.fillStyle = rgba('#000000', 0.35 * (1 - hgt));
          g.beginPath();
          g.ellipse(b.x, fy + 2, b.r * (1 - hgt * 0.5), b.r * 0.2, 0, 0, TAU);
          g.fill();
          g.globalCompositeOperation = 'lighter';
          glow(g, b.x, b.y, b.r * 2.4, COLORS.warm, 0.06 + hgt * 0.12);
          g.globalCompositeOperation = 'source-over';
          const bg = g.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.1, b.x, b.y, b.r);
          bg.addColorStop(0, '#ffffff');
          bg.addColorStop(1, '#a4a4a0');
          g.fillStyle = bg;
          g.beginPath();
          g.arc(b.x, b.y, b.r, 0, TAU);
          g.fill();
        }
      },
    };
  },
};
