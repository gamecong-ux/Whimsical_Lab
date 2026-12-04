// 照らす: move the light through the dark; shapes appear where it shines and wake up if you linger.
import type { ToyDef } from '../engine/types';
import { COLORS, PALETTE, TAU, damp, dist, glow, note, offscreen, rand, rgba } from '../engine/lib';

interface Thing {
  x: number;
  y: number;
  r: number;
  kind: number;
  color: string;
  rot: number;
  spin: number;
  lit: number;
  awake: number; // 0 asleep, grows to 1 once woken
}
interface Moth {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ph: number;
}

export const terasu: ToyDef = {
  hint: '動かして照らす',
  create(c) {
    let things: Thing[] = [];
    const moths: Moth[] = [];
    let lx = c.w / 2;
    let ly = c.h * 0.6;
    let tx = lx;
    let ty = ly;
    let resetIn = -1;
    let layer: ReturnType<typeof offscreen> | null = null;
    const LR = () => c.s * 0.22;

    const scatter = () => {
      things = [];
      let tries = 0;
      while (things.length < 11 && tries++ < 400) {
        const r = c.s * rand(0.035, 0.07);
        const x = rand(r * 2, c.w - r * 2);
        const y = rand(c.h * 0.25, c.h * 0.9);
        if (things.some((o) => dist(o.x, o.y, x, y) < (o.r + r) * 2.2)) continue;
        things.push({ x, y, r, kind: things.length % 4, color: PALETTE[things.length % PALETTE.length], rot: rand(0, TAU), spin: rand(-0.4, 0.4), lit: 0, awake: 0 });
      }
    };
    scatter();
    for (let i = 0; i < 26; i++) moths.push({ x: rand(0, c.w), y: rand(0, c.h), vx: 0, vy: 0, ph: rand(0, TAU) });

    const shape = (g: CanvasRenderingContext2D, o: Thing, alpha: number) => {
      g.save();
      g.translate(o.x, o.y + Math.sin(o.rot * 2) * o.r * 0.1 * o.awake);
      g.rotate(o.rot);
      g.strokeStyle = rgba(o.color, alpha);
      g.fillStyle = rgba(o.color, alpha * 0.25);
      g.lineWidth = 1.6;
      g.beginPath();
      if (o.kind === 0) {
        g.arc(0, 0, o.r, 0, TAU);
        g.moveTo(o.r * 0.5, 0);
        g.arc(0, 0, o.r * 0.5, 0, TAU);
      } else {
        const n = o.kind === 1 ? 3 : o.kind === 2 ? 4 : 10;
        for (let i = 0; i < n; i++) {
          const a = (i * TAU) / n - Math.PI / 2;
          const rr = o.kind === 3 && i % 2 ? o.r * 0.45 : o.r;
          if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.closePath();
      }
      g.fill();
      g.stroke();
      // eyes: closed line when asleep, dots when awake
      const ey = o.r * 0.05;
      g.fillStyle = rgba('#ffffff', alpha);
      for (const s of [-1, 1]) {
        if (o.awake > 0) {
          g.beginPath();
          g.arc(s * o.r * 0.22, ey, o.r * 0.07, 0, TAU);
          g.fill();
        } else {
          g.fillRect(s * o.r * 0.22 - o.r * 0.08, ey, o.r * 0.16, 1.2);
        }
      }
      g.restore();
    };

    return {
      resize() {
        layer = null;
      },
      down(p) {
        tx = p.x;
        ty = p.y;
      },
      update(dt, p, c2) {
        if (p.down || p.kind === 'mouse') {
          tx = p.x;
          ty = p.y;
        }
        lx = damp(lx, tx, 9, dt);
        ly = damp(ly, ty, 9, dt);
        let asleep = 0;
        things.forEach((o, i) => {
          o.rot += o.spin * dt * (0.2 + o.awake);
          const d = dist(lx, ly, o.x, o.y);
          if (o.awake === 0) {
            asleep++;
            if (d < LR() * 0.55) o.lit += dt;
            else o.lit = Math.max(0, o.lit - dt * 0.5);
            if (o.lit > 0.9) {
              o.awake = 0.001;
              c.sound.tone({ freq: note(i + 5, 220), dur: 1.2, vol: 0.09 });
              c.sound.tone({ freq: note(i + 7, 220), dur: 1, vol: 0.05, delay: 0.1 });
            }
          } else {
            o.awake = Math.min(1, o.awake + dt * 1.2);
          }
        });
        if (asleep === 0 && resetIn < 0) {
          resetIn = 3.5;
          [0, 2, 4, 5, 7].forEach((k, i) => c.sound.tone({ freq: note(k + 5, 440), dur: 0.8, vol: 0.06, delay: i * 0.1 }));
        }
        if (resetIn >= 0) {
          resetIn -= dt;
          if (resetIn < 0) scatter();
        }
        for (const m of moths) {
          const dx = lx - m.x;
          const dy = ly - m.y;
          const d = Math.hypot(dx, dy) || 1;
          const want = c.s * 0.08 + Math.sin(c2.t * 2 + m.ph) * c.s * 0.04;
          // Spring toward a small orbit around the light, plus a little sideways push and jitter.
          const pull = (d - want) * 5;
          m.vx += ((dx / d) * pull + (-dy / d) * c.s * 0.25 + rand(-1, 1) * c.s * 1.5) * dt;
          m.vy += ((dy / d) * pull + (dx / d) * c.s * 0.25 + rand(-1, 1) * c.s * 1.5) * dt;
          const f = Math.exp(-1.5 * dt);
          m.vx *= f;
          m.vy *= f;
          m.x += m.vx * dt;
          m.y += m.vy * dt;
        }
      },
      draw(g, c2) {
        // barely-there outlines in the dark
        for (const o of things) if (o.awake === 0) shape(g, o, 0.03);
        if (!layer) layer = offscreen(c.w, c.h, c.dpr);
        const L = layer.g;
        L.globalCompositeOperation = 'source-over';
        L.clearRect(0, 0, c.w, c.h);
        for (const o of things) shape(L, o, 1);
        L.fillStyle = rgba('#f4f4f0', 0.9);
        for (const m of moths) {
          const flap = 1.5 + Math.abs(Math.sin(c2.t * 18 + m.ph)) * 2;
          L.fillRect(m.x - flap, m.y - 1, flap * 2, 2);
        }
        L.globalCompositeOperation = 'destination-in';
        const r = LR();
        const gr = L.createRadialGradient(lx, ly, 0, lx, ly, r);
        gr.addColorStop(0, 'rgba(0,0,0,1)');
        gr.addColorStop(0.55, 'rgba(0,0,0,0.75)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        L.fillStyle = gr;
        L.fillRect(0, 0, c.w, c.h);
        g.globalCompositeOperation = 'lighter';
        glow(g, lx, ly, r * 1.3, COLORS.warm, 0.13);
        g.globalCompositeOperation = 'source-over';
        g.drawImage(layer.cv, 0, 0, c.w, c.h);
        g.globalCompositeOperation = 'lighter';
        for (const o of things) {
          if (o.awake <= 0) continue;
          glow(g, o.x, o.y, o.r * 2.6, o.color, 0.25 * o.awake);
          shape(g, o, 0.55 * o.awake);
        }
      },
    };
  },
};
