// 吸い込む: hold down to open a whirl that pulls in the floating dust.
import type { ToyDef } from '../engine/types';
import { COLORS, PALETTE, TAU, circle, damp, dist, glow, note, pick, rand, rgba } from '../engine/lib';

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  ph: number;
  color: string;
}

export const suikomu: ToyDef = {
  hint: '押して吸い込む',
  create(c) {
    const motes: Mote[] = [];
    const spawn = (m?: Mote): Mote => {
      const o = m ?? ({} as Mote);
      o.x = rand(0, c.w);
      o.y = rand(0, c.h);
      o.vx = 0;
      o.vy = 0;
      o.a = m ? 0 : rand(0.3, 1);
      o.ph = rand(0, TAU);
      o.color = pick(PALETTE);
      return o;
    };
    for (let i = 0; i < 340; i++) motes.push(spawn());
    let combo = 0;
    let power = 0;
    let core = 0;
    let wave = 0;
    let wx = 0;
    let wy = 0;
    let hx = c.w / 2;
    let hy = c.h / 2;

    return {
      up() {
        if (combo > 3) {
          wave = 1;
          wx = hx;
          wy = hy;
          c.sound.tone({ freq: 160 + combo * 3, to: 60, dur: 0.5, vol: 0.12 });
        }
        combo = 0;
      },
      update(dt, p, c2) {
        power = damp(power, p.down ? 1 : 0, p.down ? 4 : 8, dt);
        hx = p.x;
        hy = p.y;
        core = damp(core, Math.min(1, combo / 60), 3, dt);
        wave = Math.max(0, wave - dt * 1.4);
        const coreR = c.s * (0.02 + core * 0.03);
        for (const m of motes) {
          m.a = Math.min(1, m.a + dt * 0.5);
          // idle drift
          const t = c2.t;
          const tx = Math.cos(t * 0.3 + m.ph) * c.s * 0.03;
          const ty = Math.sin(t * 0.23 + m.ph * 1.3) * c.s * 0.03 - c.s * 0.01;
          m.vx = damp(m.vx, tx, 0.8, dt);
          m.vy = damp(m.vy, ty, 0.8, dt);
          if (power > 0.02) {
            const dx = hx - m.x;
            const dy = hy - m.y;
            const d = Math.hypot(dx, dy) || 0.01;
            // Fast dust could jump over the hole in one frame, so also catch it if this step would reach it.
            const reach = Math.hypot(m.vx, m.vy) * dt;
            if (p.down && (d < coreR * 2.5 || (reach > d && m.vx * dx + m.vy * dy > 0))) {
              spawn(m);
              combo++;
              if (c.sound.throttle('sui-blip', 28)) c.sound.tone({ freq: note(8 + (combo % 12), 220), dur: 0.08, vol: 0.04, type: 'sine' });
              continue;
            }
            const pull = power * c.s * 5 * Math.min(5, (c.s * 0.25) / (d + c.s * 0.04));
            m.vx += ((dx / d) * pull + (-dy / d) * pull * 0.3) * dt;
            m.vy += ((dy / d) * pull + (dx / d) * pull * 0.3) * dt;
            // Drag on the sideways (orbiting) part only, so dust spirals in instead of circling forever.
            const tang = (m.vx * -dy + m.vy * dx) / d;
            const tf = 1 - Math.exp(-2.5 * power * dt);
            m.vx -= (-dy / d) * tang * tf;
            m.vy -= (dx / d) * tang * tf;
            const f = Math.exp(-0.6 * dt);
            m.vx *= f;
            m.vy *= f;
          }
          if (wave > 0) {
            const d = dist(m.x, m.y, wx, wy);
            const front = (1 - wave) * c.s * 0.9;
            if (Math.abs(d - front) < c.s * 0.05 && d > 0) {
              m.vx += ((m.x - wx) / d) * c.s * 3 * dt * 10;
              m.vy += ((m.y - wy) / d) * c.s * 3 * dt * 10;
            }
          }
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.x < -20 || m.x > c.w + 20 || m.y < -20 || m.y > c.h + 20) spawn(m);
        }
        if (p.down && c.sound.throttle('sui-hum', 260)) {
          c.sound.noise({ freq: 220 + core * 200, q: 2, dur: 0.32, vol: 0.05 + core * 0.05, attack: 0.08 });
        }
      },
      draw(g) {
        g.globalCompositeOperation = 'lighter';
        for (const m of motes) {
          const sp = Math.hypot(m.vx, m.vy);
          g.strokeStyle = rgba(m.color, m.a * 0.8);
          g.fillStyle = rgba(m.color, m.a * 0.85);
          if (sp > c.s * 0.3) {
            g.lineWidth = 1.5;
            g.beginPath();
            g.moveTo(m.x, m.y);
            g.lineTo(m.x - m.vx * 0.035, m.y - m.vy * 0.035);
            g.stroke();
          } else {
            g.fillRect(m.x - 1, m.y - 1, 2, 2);
          }
        }
        if (power > 0.02) {
          const r = c.s * (0.02 + core * 0.03);
          glow(g, hx, hy, r * 6, COLORS.violet, 0.25 * power);
          glow(g, hx, hy, r * 2, COLORS.text, 0.5 * power);
          g.globalCompositeOperation = 'source-over';
          g.fillStyle = rgba('#030305', 0.95 * power);
          circle(g, hx, hy, r);
          g.fill();
          g.globalCompositeOperation = 'lighter';
        }
        if (wave > 0) {
          g.strokeStyle = rgba(COLORS.violet, wave * 0.5);
          g.lineWidth = 2;
          circle(g, wx, wy, (1 - wave) * c.s * 0.9);
          g.stroke();
        }
      },
    };
  },
};
