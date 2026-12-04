// 伸ばす１: the same soft ball as 伸ばす２, but stretchy like clay: grab its edge and pull it out.
// Let go and it slowly eases back into a ball without wobbling; grab it again on the way and it
// carries on from the shape it has (no jump).
import type { ToyDef } from '../engine/types';
import { COLORS, clamp, damp, glow, rgba } from '../engine/lib';

// The ball is a square grid of points bent into a circle (its outer ring is the ball's edge).
const N = 25; // grid points per side

// How it feels (tune here)
const SPREAD = 0.055; // how much the ball holds its shape: small = the pull spreads wider
const GRAB_WIDTH = 0.45; // × radius: how wide a piece of the edge you grab
const MAX_PULL = 0.5; // × c.s: furthest you can pull
const RETURN = 0.9; // per second: how fast it eases back into a ball after letting go (small = slower)

export const nobasuBall: ToyDef = {
  hint: 'ふちをつかんで伸ばす',
  create(c) {
    // Each point's offset from where it rests, in two parts (resize-safe: rest positions are recomputed):
    // bx/by = the shape left by earlier pulls (kept), dx/dy = the pull happening right now.
    const bx = new Float32Array(N * N);
    const by = new Float32Array(N * N);
    const dx = new Float32Array(N * N);
    const dy = new Float32Array(N * N);
    const pinW = new Float32Array(N * N); // how strongly each edge point follows the pull (0 = free)
    // Where each point rests inside a unit circle (square → disc mapping), and its shading.
    const ux = new Float32Array(N * N);
    const uy = new Float32Array(N * N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const u = (i / (N - 1)) * 2 - 1;
        const v = (j / (N - 1)) * 2 - 1;
        ux[j * N + i] = u * Math.sqrt(1 - (v * v) / 2);
        uy[j * N + i] = v * Math.sqrt(1 - (u * u) / 2);
      }
    }
    let pull = { x: 0, y: 0 }; // the pull, in px
    let holding = false;
    let press = { x: 0, y: 0 };
    let grabbed = -1;
    let ring = 0;
    let hand = { x: 0, y: 0 };
    let lastStretch = 0;

    const cx = () => c.w / 2;
    const cy = () => c.h * 0.56;
    const R = () => c.s * 0.15;
    const idx = (i: number, j: number) => j * N + i;
    const restX = (k: number) => cx() + ux[k] * R();
    const restY = (k: number) => cy() + uy[k] * R();
    const px = (k: number) => restX(k) + bx[k] + dx[k];
    const py = (k: number) => restY(k) + by[k] + dy[k];

    // The outer ring, in order around the ball.
    const edge: number[] = [];
    for (let i = 0; i < N; i++) edge.push(idx(i, 0));
    for (let j = 1; j < N; j++) edge.push(idx(N - 1, j));
    for (let i = N - 2; i >= 0; i--) edge.push(idx(i, N - 1));
    for (let j = N - 2; j > 0; j--) edge.push(idx(0, j));

    return {
      down(p) {
        // Grab the nearest point on the edge (pressing inside still grabs the closest edge).
        let best = edge[0];
        let bd = Infinity;
        for (const k of edge) {
          const d = Math.hypot(px(k) - p.x, py(k) - p.y);
          if (d < bd) {
            bd = d;
            best = k;
          }
        }
        // Only when pressing on or near the ball (its stretched parts count too).
        if (bd > c.s * 0.1 && Math.hypot(p.x - cx(), p.y - cy()) > R() * 1.3) return;
        grabbed = best;
        const sigma = R() * GRAB_WIDTH;
        pinW.fill(0);
        for (const k of edge) {
          const d = Math.hypot(restX(k) - restX(best), restY(k) - restY(best));
          pinW[k] = Math.exp(-((d / sigma) ** 2));
        }
        // The new pull starts from the current shape, so nothing jumps.
        pull = { x: 0, y: 0 };
        press = { x: p.x, y: p.y };
        holding = true;
        hand = { x: p.x, y: p.y };
        c.sound.tone({ freq: 200, to: 260, dur: 0.07, vol: 0.05, type: 'triangle' });
      },
      move(p) {
        if (!holding) return;
        hand = { x: p.x, y: p.y };
        let x = p.x - press.x;
        let y = p.y - press.y;
        const l = Math.hypot(x, y);
        const max = c.s * MAX_PULL;
        if (l > max) {
          x *= max / l;
          y *= max / l;
        }
        pull = { x, y };
      },
      up() {
        if (!holding) return;
        holding = false;
        // Keep the shape for now: what this pull did becomes part of the ball, then eases back in update().
        for (let k = 0; k < N * N; k++) {
          bx[k] += dx[k];
          by[k] += dy[k];
        }
        dx.fill(0);
        dy.fill(0);
        pinW.fill(0);
        grabbed = -1;
        const amt = clamp(Math.hypot(pull.x, pull.y) / (c.s * MAX_PULL), 0, 1);
        pull = { x: 0, y: 0 };
        if (amt > 0.1) c.sound.noise({ freq: 500 + amt * 600, q: 0.7, dur: 0.6, vol: 0.03 + amt * 0.05, type: 'lowpass', attack: 0.05 });
      },
      update(dt) {
        ring = damp(ring, holding ? 1 : 0, holding ? 14 : 6, dt);
        if (!holding) {
          // Ease back into a ball: the kept shape just fades, so nothing overshoots or sways.
          const f = Math.exp(-RETURN * dt);
          for (let k = 0; k < N * N; k++) {
            bx[k] *= f;
            by[k] *= f;
          }
          return;
        }
        // Relax: each free point settles at the average of its neighbours,
        // with a light pull toward its resting place so the ball keeps its shape.
        for (let it = 0; it < 28; it++) {
          for (let j = 0; j < N; j++) {
            for (let i = 0; i < N; i++) {
              const k = idx(i, j);
              if (pinW[k] > 0.04) {
                dx[k] = pull.x * pinW[k];
                dy[k] = pull.y * pinW[k];
                continue;
              }
              let sx = 0;
              let sy = 0;
              let n = 0;
              if (i > 0) { sx += dx[k - 1]; sy += dy[k - 1]; n++; }
              if (i < N - 1) { sx += dx[k + 1]; sy += dy[k + 1]; n++; }
              if (j > 0) { sx += dx[k - N]; sy += dy[k - N]; n++; }
              if (j < N - 1) { sx += dx[k + N]; sy += dy[k + N]; n++; }
              dx[k] = sx / (n + SPREAD * n);
              dy[k] = sy / (n + SPREAD * n);
            }
          }
        }
        // A rubbery creak that rises as it gets thinner.
        const stretch = clamp(Math.hypot(pull.x, pull.y) / (c.s * MAX_PULL), 0, 1);
        if (holding && Math.abs(stretch - lastStretch) > 0.02 && c.sound.throttle('ball-creak', 80)) {
          c.sound.tone({ freq: 120 + stretch * 340, dur: 0.1, vol: 0.03, type: 'triangle', attack: 0.02 });
          lastStretch = stretch;
        }
        if (!holding) lastStretch = 0;
      },
      draw(g) {
        const r = R();
        const outline = () => {
          g.beginPath();
          edge.forEach((k, n) => (n ? g.lineTo(px(k), py(k)) : g.moveTo(px(k), py(k))));
          g.closePath();
        };
        // Soft halo behind the ball (same as 伸ばす２).
        g.globalCompositeOperation = 'lighter';
        glow(g, cx(), cy(), r * 2.6, COLORS.teal, 0.16);
        g.globalCompositeOperation = 'source-over';

        // A solid mid-grey underlay, so the tiny gaps between cells never show the dark background.
        outline();
        g.fillStyle = '#9a9a96';
        g.fill();

        // The body, shaded like a sphere (light from the upper left); the shading travels with the clay.
        for (let j = 0; j < N - 1; j++) {
          for (let i = 0; i < N - 1; i++) {
            const a = idx(i, j);
            const b = a + 1;
            const cc = a + N + 1;
            const d = a + N;
            const mu = (ux[a] + ux[cc]) / 2;
            const mv = (uy[a] + uy[cc]) / 2;
            const shade = clamp(1 - Math.hypot(mu + 0.35, mv + 0.4) / 1.6, 0, 1); // 1 = highlight
            const tone = Math.round(78 + shade * 170);
            g.fillStyle = `rgb(${tone},${tone},${tone - 3})`;
            g.beginPath();
            g.moveTo(px(a), py(a));
            g.lineTo(px(b), py(b));
            g.lineTo(px(cc), py(cc));
            g.lineTo(px(d), py(d));
            g.closePath();
            g.fill();
          }
        }
        // Outline
        g.strokeStyle = rgba('#f8f8f4', 0.5);
        g.lineWidth = 1.5;
        g.lineJoin = 'round';
        outline();
        g.stroke();

        if (ring > 0.01 && grabbed >= 0) {
          g.strokeStyle = rgba('#e4e4e0', 0.55 * ring);
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(hand.x, hand.y, c.s * 0.03, 0, Math.PI * 2);
          g.stroke();
        }
      },
    };
  },
};
