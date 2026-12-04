// 跳ぶ: press to crouch and charge, release to jump toward where you let go.
// You can charge again in mid-air; letting go in the air jumps toward the pointer.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, circle, clamp, damp, glow, rgba } from '../engine/lib';

export const tobu: ToyDef = {
  hint: '押してためて跳ぶ',
  create(c) {
    let x = c.w / 2;
    let y = 0; // height above the floor
    let vx = 0;
    let vy = 0;
    let charge = 0;
    let charging = false;
    let sq = 1; // vertical squash (1 = round)
    let sv = 0;
    let px = c.w / 2; // pointer, for the charge ring
    let py = c.h / 2;
    let ring = 0; // ring visibility 0..1
    const trail: { x: number; y: number; a: number }[] = [];
    const R = () => c.s * 0.06;
    const floor = () => c.h * 0.76;

    return {
      resize() {
        x = clamp(x, R(), c.w - R());
      },
      down() {
        charging = true;
        charge = 0;
      },
      up(p) {
        if (!charging) return;
        charging = false;
        const power = c.s * (0.8 + 1.1 * charge);
        if (y <= 0) {
          // From the floor: straight up, drifting toward where you let go.
          // Full charge reaches about half the screen height: v² / 2g = (1.9s)² / 6.4s ≈ 0.56s.
          vy = power;
          vx = clamp((p.x - x) * 1.3, -c.s * 0.9, c.s * 0.9);
          y = 0.001;
        } else {
          // In the air: jump toward the pointer (screen y points down, our y points up).
          const dx = p.x - x;
          const dy = floor() - y - R() - p.y;
          const d = Math.hypot(dx, dy) || 1;
          const sp = power * 0.95;
          vx = (dx / d) * sp;
          vy = (dy / d) * sp;
        }
        sv = 6 * charge;
        c.sound.tone({ freq: 200 + charge * 160, to: 480 + charge * 620, dur: 0.2, type: 'triangle', vol: 0.16 });
        charge = 0;
      },
      update(dt, p) {
        px = p.x;
        py = p.y;
        ring = damp(ring, charging ? 1 : 0, charging ? 14 : 6, dt);
        if (charging && c.sound.throttle('tobu-charge', 120)) {
          c.sound.tone({ freq: 160 + charge * 420, dur: 0.07, vol: 0.025 + charge * 0.02, type: 'sine' });
        }
        if (charging) {
          charge = Math.min(1, charge + dt * 1.1);
          sq = damp(sq, 1 - 0.42 * charge, 16, dt);
          sv = 0;
        } else {
          sv += (1 - sq) * 340 * dt;
          sv *= Math.exp(-10 * dt);
          sq += sv * dt;
        }
        if (y > 0) {
          vy -= c.s * 3.2 * dt;
          y += vy * dt;
          x += vx * dt;
          if (x < R()) { x = R(); vx = -vx * 0.6; }
          if (x > c.w - R()) { x = c.w - R(); vx = -vx * 0.6; }
          const ceil = floor() - R() * 2;
          if (y > ceil) { y = ceil; if (vy > 0) vy = -vy * 0.4; }
          trail.push({ x, y, a: 0.6 });
          if (y <= 0) {
            const impact = Math.min(1, -vy / (c.s * 2.6));
            y = 0;
            vy = 0;
            vx = 0;
            sq = 1 - 0.5 * impact;
            sv = 0;
            c.sound.tone({ freq: 130, to: 55, dur: 0.25, vol: 0.08 + 0.3 * impact });
            c.sound.noise({ freq: 260, dur: 0.09, vol: 0.12 * impact, type: 'lowpass' });
          }
        }
        for (const t of trail) t.a -= dt * 2.2;
        while (trail.length && trail[0].a <= 0) trail.shift();
      },
      draw(g) {
        const fy = floor();
        const r = R();
        // floor
        const lg = g.createLinearGradient(0, 0, c.w, 0);
        lg.addColorStop(0, rgba(COLORS.text, 0));
        lg.addColorStop(0.5, rgba(COLORS.text, 0.28));
        lg.addColorStop(1, rgba(COLORS.text, 0));
        g.fillStyle = lg;
        g.fillRect(0, fy, c.w, 1);
        // shadow
        const k = 1 / (1 + y / (c.s * 0.35));
        g.fillStyle = rgba('#000000', 0.5 * k);
        g.beginPath();
        g.ellipse(x, fy + 2, r * 1.2 * k, r * 0.22 * k, 0, 0, Math.PI * 2);
        g.fill();
        // trail
        g.globalCompositeOperation = 'lighter';
        for (const t of trail) glow(g, t.x, fy - t.y - r, r * 0.9, COLORS.warm, t.a * 0.25);
        // ball
        const air = y > 0 ? 1 + Math.min(0.28, Math.abs(vy) / (c.s * 9)) : 1;
        const sy = sq * air;
        const sx = 1 / Math.pow(sy, 0.7);
        glow(g, x, fy - y - r * sy, r * 3, COLORS.warm, 0.22 + charge * 0.35);
        g.globalCompositeOperation = 'source-over';
        g.save();
        g.translate(x, fy - y);
        g.scale(sx, sy);
        const bg = g.createRadialGradient(-r * 0.3, -r * 1.35, r * 0.1, 0, -r, r);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.5, COLORS.warm);
        bg.addColorStop(1, '#8e8e8a');
        g.fillStyle = bg;
        circle(g, 0, -r, r);
        g.fill();
        g.restore();
        // Charge ring around the pointer: fills up while you hold.
        if (ring > 0.01) {
          const rr = c.s * 0.045;
          g.lineCap = 'round';
          g.lineWidth = 2;
          g.strokeStyle = rgba(COLORS.text, 0.25 * ring);
          circle(g, px, py, rr);
          g.stroke();
          g.lineWidth = 4;
          g.strokeStyle = rgba('#ffffff', (0.55 + 0.4 * charge) * ring);
          g.beginPath();
          g.arc(px, py, rr, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.001, charge));
          g.stroke();
          if (charge >= 1) {
            g.globalCompositeOperation = 'lighter';
            glow(g, px, py, rr * 2.2, COLORS.warm, (0.25 + 0.1 * Math.sin(c.t * 18)) * ring);
            g.globalCompositeOperation = 'source-over';
          }
          // Faint line from the ball toward the pointer: where the jump will aim.
          if (y > 0) {
            g.setLineDash([3, 6]);
            g.lineWidth = 1.5;
            g.strokeStyle = rgba(COLORS.text, 0.3 * ring);
            g.beginPath();
            g.moveTo(x, fy - y - r);
            g.lineTo(px, py);
            g.stroke();
            g.setLineDash([]);
          }
        }
      },
    };
  },
};
