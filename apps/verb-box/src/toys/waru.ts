// 割る: tap the glass to crack it; keep tapping and it shatters, then a new pane appears.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, rand, randInt, rgba } from '../engine/lib';
import type { Vec } from '../engine/geom';

interface Shard {
  pts: Vec[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
}

const HITS_TO_BREAK = 4;

export const waru: ToyDef = {
  hint: 'たたいて割る',
  create(c) {
    let cracks: Vec[][] = [];
    let hits = 0;
    let shards: Shard[] = [];
    let phase: 'pane' | 'broken' = 'pane';
    let timer = 0;
    let appear = 1;
    let flash = 0;

    const pane = () => {
      let W = Math.min(c.w * 0.78, c.s * 1.05);
      let H = W * 0.72;
      if (H > c.h * 0.58) {
        H = c.h * 0.58;
        W = H / 0.72;
      }
      return { x0: c.w / 2 - W / 2, y0: c.h * 0.56 - H / 2, W, H };
    };

    const crackAt = (x: number, y: number) => {
      const P = pane();
      const inside = (q: Vec) => q.x > P.x0 && q.x < P.x0 + P.W && q.y > P.y0 && q.y < P.y0 + P.H;
      const k = randInt(6, 9);
      const rays: Vec[][] = [];
      for (let i = 0; i < k; i++) {
        let a = (i * TAU) / k + rand(-0.3, 0.3);
        const L = P.W * rand(0.2, 0.45) * (0.7 + hits * 0.25);
        const line: Vec[] = [{ x, y }];
        let px = x;
        let py = y;
        for (let s = 0; s < 7; s++) {
          a += rand(-0.25, 0.25);
          px += Math.cos(a) * (L / 7);
          py += Math.sin(a) * (L / 7);
          const q = { x: px, y: py };
          if (!inside(q)) break;
          line.push(q);
        }
        rays.push(line);
      }
      cracks.push(...rays);
      // Rings joining the rays near the impact point.
      for (const ringR of [rand(0.03, 0.06), rand(0.08, 0.13)]) {
        const ring: Vec[] = [];
        for (const ray of rays) {
          const idx = clamp(Math.round((ringR * P.W) / (P.W * 0.05)), 1, ray.length - 1);
          if (ray[idx]) ring.push(ray[idx]);
        }
        if (ring.length > 2) cracks.push([...ring, ring[0]]);
      }
    };

    const shatter = (ix: number, iy: number) => {
      const P = pane();
      const cols = 7;
      const rows = 5;
      const grid: Vec[][] = [];
      for (let j = 0; j <= rows; j++) {
        grid.push([]);
        for (let i = 0; i <= cols; i++) {
          const edgeX = i === 0 || i === cols;
          const edgeY = j === 0 || j === rows;
          grid[j].push({
            x: P.x0 + (P.W * i) / cols + (edgeX ? 0 : rand(-0.35, 0.35) * (P.W / cols)),
            y: P.y0 + (P.H * j) / rows + (edgeY ? 0 : rand(-0.35, 0.35) * (P.H / rows)),
          });
        }
      }
      shards = [];
      const add = (pts: Vec[]) => {
        const x = pts.reduce((s, q) => s + q.x, 0) / pts.length;
        const y = pts.reduce((s, q) => s + q.y, 0) / pts.length;
        const d = Math.hypot(x - ix, y - iy) || 1;
        const sp = c.s * rand(0.3, 1.3) * Math.max(0.2, 1 - d / (P.W * 0.9));
        shards.push({
          pts: pts.map((q) => ({ x: q.x - x, y: q.y - y })), x, y,
          vx: ((x - ix) / d) * sp + rand(-0.1, 0.1) * c.s, vy: ((y - iy) / d) * sp - c.s * rand(0, 0.4),
          rot: 0, vr: rand(-4, 4),
        });
      };
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const a = grid[j][i];
          const b = grid[j][i + 1];
          const cc = grid[j + 1][i + 1];
          const d = grid[j + 1][i];
          if (Math.random() < 0.5) {
            add([a, b, cc]);
            add([a, cc, d]);
          } else {
            add([a, b, d]);
            add([b, cc, d]);
          }
        }
      }
      phase = 'broken';
      timer = 2;
      cracks = [];
      c.sound.noise({ freq: 3000, dur: 0.6, vol: 0.4, type: 'highpass', attack: 0.001 });
      c.sound.noise({ freq: 900, q: 0.6, dur: 0.25, vol: 0.25, attack: 0.001 });
      for (let i = 0; i < 12; i++) {
        c.sound.tone({ freq: rand(2200, 5200), dur: rand(0.08, 0.3), vol: rand(0.02, 0.06), delay: rand(0.02, 0.7) });
      }
    };

    return {
      down(p) {
        if (phase !== 'pane' || appear < 1) return;
        const P = pane();
        if (p.x < P.x0 || p.x > P.x0 + P.W || p.y < P.y0 || p.y > P.y0 + P.H) return;
        hits++;
        flash = 1;
        if (hits >= HITS_TO_BREAK) {
          shatter(p.x, p.y);
          return;
        }
        crackAt(p.x, p.y);
        c.sound.noise({ freq: 4200, dur: 0.06, vol: 0.3, type: 'highpass', attack: 0.001 });
        c.sound.noise({ freq: 1400, q: 1, dur: 0.12, vol: 0.12, attack: 0.001 });
        c.sound.tone({ freq: rand(2600, 3800), dur: 0.35, vol: 0.06 });
      },
      update(dt) {
        flash = Math.max(0, flash - dt * 4);
        if (phase === 'broken') {
          for (const s of shards) {
            s.vy += c.s * 3 * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.rot += s.vr * dt;
          }
          timer -= dt;
          if (timer <= 0) {
            phase = 'pane';
            hits = 0;
            shards = [];
            appear = 0;
          }
        } else if (appear < 1) {
          appear = Math.min(1, appear + dt * 1.5);
        }
      },
      draw(g) {
        const P = pane();
        if (phase === 'pane') {
          const a = appear;
          g.fillStyle = rgba(COLORS.blue, 0.06 * a + flash * 0.05);
          g.fillRect(P.x0, P.y0, P.W, P.H);
          g.save();
          g.beginPath();
          g.rect(P.x0, P.y0, P.W, P.H);
          g.clip();
          const sh = g.createLinearGradient(P.x0, P.y0, P.x0 + P.W, P.y0 + P.H);
          sh.addColorStop(0.2, rgba('#ffffff', 0));
          sh.addColorStop(0.3, rgba('#ffffff', 0.07 * a));
          sh.addColorStop(0.36, rgba('#ffffff', 0));
          sh.addColorStop(0.42, rgba('#ffffff', 0.04 * a));
          sh.addColorStop(0.45, rgba('#ffffff', 0));
          g.fillStyle = sh;
          g.fillRect(P.x0, P.y0, P.W, P.H);
          g.lineJoin = 'round';
          for (const [lw, alpha] of [[3, 0.12], [1, 0.75]] as const) {
            g.lineWidth = lw;
            g.strokeStyle = rgba('#f6f6f4', alpha);
            g.beginPath();
            for (const line of cracks) {
              line.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
            }
            g.stroke();
          }
          g.restore();
          g.shadowColor = rgba(COLORS.blue, 0.6);
          g.shadowBlur = 16;
          g.strokeStyle = rgba(COLORS.blue, 0.65 * a);
          g.lineWidth = 1.5;
          g.strokeRect(P.x0, P.y0, P.W, P.H);
          g.shadowBlur = 0;
        } else {
          for (const s of shards) {
            g.save();
            g.translate(s.x, s.y);
            g.rotate(s.rot);
            g.beginPath();
            s.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
            g.closePath();
            g.fillStyle = rgba(COLORS.blue, 0.1);
            g.fill();
            g.strokeStyle = rgba('#f6f6f4', 0.55);
            g.lineWidth = 1;
            g.stroke();
            g.restore();
          }
        }
      },
    };
  },
};
