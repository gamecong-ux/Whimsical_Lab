// はためく: a flag on a pole. Sweep across the screen to send a gust; the flag lifts, ripples and snaps,
// then sinks back to a lazy wave in the light breeze.
import type { ToyDef } from '../engine/types';
import { clamp, damp, rgba } from '../engine/lib';

const NX = 28;
const NY = 8;
const BREEZE = 0.3; // wind when nobody is touching (0..1)
const GUST = 0.35; // how much a sweep adds (per c.s per second of pointer speed)

export const hatameku: ToyDef = {
  hint: 'なぞるとはためく',
  create(c) {
    const pole = () => ({ x: c.w * 0.5 - Math.min(c.w * 0.34, c.s * 0.46), top: c.h * 0.33, bottom: c.h * 0.8 });
    const fw = () => Math.min(c.w * 0.6, c.s * 0.8);
    const fh = () => fw() * 0.56;
    let wind = BREEZE;
    let gust = 0;
    let phase = 0;
    let lastSnap = 0;
    // flag point positions, rebuilt every frame
    const X = new Float32Array(NX * NY);
    const Y = new Float32Array(NX * NY);
    const S = new Float32Array(NX * NY); // slope across the cloth, for shading

    return {
      update(dt, p) {
        if (p.down) gust = Math.min(1.2, gust + (Math.hypot(p.vx, p.vy) / c.s) * GUST * dt * 2);
        gust *= Math.exp(-0.7 * dt);
        wind = damp(wind, BREEZE + gust, 4, dt);
        phase += dt * (2.5 + wind * 9);
        // snapping sound: faster and louder in strong wind
        lastSnap -= dt;
        if (wind > 0.45 && lastSnap <= 0) {
          c.sound.noise({ freq: 350 + Math.random() * 250, q: 1.4, dur: 0.06, vol: Math.min(0.14, (wind - 0.4) * 0.2), type: 'bandpass', attack: 0.003 });
          lastSnap = 0.5 / wind;
        }
        const P = pole();
        const L = fw();
        const H = fh();
        // Weak wind: the flag droops along the pole. Strong wind: it flies straight out.
        const droop = (1 - clamp(wind, 0, 1)) * 0.5;
        const dirX = Math.cos(droop);
        const dirY = Math.sin(droop);
        const amp = L * (0.05 + 0.07 * clamp(wind, 0, 1.2));
        const k = (Math.PI * 2 * (1.3 + wind * 0.6)) / L;
        for (let j = 0; j < NY; j++) {
          const v = j / (NY - 1);
          let along = 0;
          let prevZ = 0;
          for (let i = 0; i < NX; i++) {
            const u = i / (NX - 1);
            // depth wave, zero at the pole, travelling outward; the bottom lags a little behind the top
            const z = amp * u * Math.sin(k * u * L - phase + v * 0.9) * (1 + 0.25 * Math.sin(phase * 0.37 + v));
            if (i > 0) {
              const ds = L / (NX - 1);
              const slope = (z - prevZ) / ds;
              along += ds / Math.sqrt(1 + slope * slope); // a wavy cloth looks shorter
              S[j * NX + i] = slope;
            } else S[j * NX] = 0;
            prevZ = z;
            const sag = (1 - clamp(wind, 0, 1)) * u * u * H * 0.15 * (1 - v * 0.5);
            X[j * NX + i] = P.x + along * dirX;
            Y[j * NX + i] = P.top + v * H + along * dirY + sag + z * 0.3;
          }
        }
      },
      draw(g) {
        const P = pole();
        // pole
        g.fillStyle = '#141416';
        g.fillRect(P.x - 5, P.top - c.s * 0.04, 8, P.bottom - P.top + c.s * 0.04);
        g.fillStyle = '#d2d2cd';
        g.fillRect(P.x - 3, P.top - c.s * 0.04, 4, P.bottom - P.top + c.s * 0.04);
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(P.x - 1, P.top - c.s * 0.045, 6, 0, Math.PI * 2);
        g.fill();
        // cloth: lit where it faces the light, shadowed in the folds
        for (let j = 0; j < NY - 1; j++) {
          for (let i = 0; i < NX - 1; i++) {
            const a = j * NX + i;
            const sl = (S[a + 1] + S[a + 1 + NX]) / 2;
            const light = clamp(0.62 - sl * 2.6, 0.1, 1);
            const v = Math.round(50 + light * 190);
            g.fillStyle = `rgb(${v},${v},${v - 4})`;
            g.beginPath();
            g.moveTo(X[a], Y[a]);
            g.lineTo(X[a + 1], Y[a + 1]);
            g.lineTo(X[a + 1 + NX], Y[a + 1 + NX]);
            g.lineTo(X[a + NX], Y[a + NX]);
            g.closePath();
            g.fill();
            g.strokeStyle = g.fillStyle;
            g.lineWidth = 1;
            g.stroke();
          }
        }
        g.strokeStyle = rgba('#141416', 0.8);
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i < NX; i++) (i ? g.lineTo(X[i], Y[i]) : g.moveTo(X[i], Y[i]));
        for (let j = 0; j < NY; j++) g.lineTo(X[j * NX + NX - 1], Y[j * NX + NX - 1]);
        for (let i = NX - 1; i >= 0; i--) g.lineTo(X[(NY - 1) * NX + i], Y[(NY - 1) * NX + i]);
        g.stroke();
      },
    };
  },
};
