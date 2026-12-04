// ひねる: a tap. Circle around the handle to twist it open; the more you twist, the stronger the water runs.
// One full circle opens it all the way. Twist the other way to close it. It stays where you leave it.
import type { ToyDef } from '../engine/types';
import { TAU, clamp, rand, rgba } from '../engine/lib';

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const MAX_TURN = TAU; // one full turn of your finger around the handle opens it all the way

export const hineru: ToyDef = {
  hint: '回してひねる',
  create(c) {
    const knob = () => ({ x: c.w * 0.42, y: c.h * 0.38 });
    const spout = () => ({ x: c.w * 0.42 + c.s * 0.2, y: c.h * 0.44 });
    const sink = () => ({ x0: c.w * 0.42 + c.s * 0.05, x1: c.w * 0.42 + c.s * 0.35, top: c.h * 0.68, bottom: c.h * 0.79 });
    let turn = 0; // radians the handle has been turned
    let held = false;
    let lastA = 0;
    let clickAcc = 0;
    let level = 0; // water in the basin 0..1
    const drops: Drop[] = [];
    let carry = 0;

    return {
      down(p) {
        const K = knob();
        if (Math.hypot(p.x - K.x, p.y - K.y) > c.s * 0.2) return;
        held = true;
        lastA = Math.atan2(p.y - K.y, p.x - K.x);
      },
      move(p) {
        if (!held) return;
        const K = knob();
        const a = Math.atan2(p.y - K.y, p.x - K.x);
        let da = a - lastA;
        if (da > Math.PI) da -= TAU;
        if (da < -Math.PI) da += TAU;
        lastA = a;
        const before = turn;
        turn = clamp(turn - da, 0, MAX_TURN); // counter-clockwise opens
        clickAcc += Math.abs(turn - before);
        if (clickAcc > 0.4) {
          clickAcc = 0;
          c.sound.noise({ freq: 1800, q: 6, dur: 0.02, vol: 0.05, type: 'bandpass', attack: 0.001 });
        }
        if ((before > 0 && turn === 0) || (before < MAX_TURN && turn === MAX_TURN)) c.sound.tone({ freq: 180, dur: 0.06, vol: 0.08, type: 'square' });
      },
      up() {
        held = false;
      },
      update(dt) {
        const flow = turn / MAX_TURN;
        const S = spout();
        const B = sink();
        carry += flow * flow * dt * 260;
        while (carry >= 1) {
          carry -= 1;
          drops.push({ x: S.x + rand(-1, 1) * (1 + flow * 3), y: S.y, vx: rand(-4, 4) * flow, vy: c.s * 0.1 * flow });
        }
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.vy += c.s * 3 * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          const surf = B.bottom - level * (B.bottom - B.top);
          if (d.y > surf) {
            drops.splice(i, 1);
            level = Math.min(1, level + 0.0006);
          }
        }
        // the drain lets it out slowly
        level = Math.max(0, level - dt * 0.03);
        if (flow > 0.02 && c.sound.throttle('hineru-water', 80)) c.sound.noise({ freq: 1200 + flow * 1500 - level * 600, q: 0.6, dur: 0.12, vol: 0.02 + flow * 0.06, type: 'bandpass', attack: 0.02 });
      },
      draw(g) {
        const K = knob();
        const S = spout();
        const B = sink();
        // pipe and spout
        g.fillStyle = '#141416';
        g.fillRect(K.x - c.s * 0.03, K.y - c.s * 0.01, S.x - K.x + c.s * 0.05, c.s * 0.07);
        g.fillStyle = '#b4b4b0';
        g.fillRect(K.x - c.s * 0.03 + 2, K.y + 1, S.x - K.x + c.s * 0.05 - 4, c.s * 0.05 - 2);
        g.fillStyle = '#141416';
        g.fillRect(S.x - c.s * 0.025, K.y, c.s * 0.05, S.y - K.y + 2);
        g.fillStyle = '#d2d2cd';
        g.fillRect(S.x - c.s * 0.02, K.y + 2, c.s * 0.04, S.y - K.y - 2);
        // water stream: drops plus a column when it runs hard
        const flow = turn / MAX_TURN;
        if (flow > 0.15) {
          const surf = B.bottom - level * (B.bottom - B.top);
          g.fillStyle = rgba('#e4e4e0', 0.25 + flow * 0.4);
          const w = 1 + flow * c.s * 0.02;
          g.fillRect(S.x - w / 2, S.y, w, surf - S.y);
        }
        g.fillStyle = rgba('#e4e4e0', 0.8);
        for (const d of drops) g.fillRect(d.x - 1.2, d.y - 2, 2.4, 4);
        // basin
        const surf = B.bottom - level * (B.bottom - B.top);
        if (level > 0.005) {
          g.fillStyle = rgba('#9a9a96', 0.5);
          g.fillRect(B.x0, surf, B.x1 - B.x0, B.bottom - surf);
        }
        g.strokeStyle = rgba('#f0f0ec', 0.8);
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(B.x0, B.top);
        g.lineTo(B.x0, B.bottom);
        g.lineTo(B.x1, B.bottom);
        g.lineTo(B.x1, B.top);
        g.stroke();
        // handle: a cross that turns
        g.save();
        g.translate(K.x, K.y + c.s * 0.025);
        g.rotate(-turn);
        const arm = c.s * 0.09;
        for (let k = 0; k < 4; k++) {
          g.rotate(TAU / 4);
          g.fillStyle = '#141416';
          g.fillRect(-c.s * 0.016, 0, c.s * 0.032, arm);
          g.fillStyle = '#e8e8e4';
          g.fillRect(-c.s * 0.012, 2, c.s * 0.024, arm - 4);
          g.beginPath();
          g.arc(0, arm, c.s * 0.022, 0, TAU);
          g.fillStyle = '#ffffff';
          g.fill();
          g.strokeStyle = '#141416';
          g.lineWidth = 2;
          g.stroke();
        }
        g.beginPath();
        g.arc(0, 0, c.s * 0.03, 0, TAU);
        g.fillStyle = '#3a3a3d';
        g.fill();
        g.stroke();
        g.restore();
        // how open: a little arc meter
        g.strokeStyle = rgba('#e4e4e0', 0.3);
        g.lineWidth = 3;
        g.beginPath();
        g.arc(K.x, K.y + c.s * 0.025, c.s * 0.14, -Math.PI / 2, -Math.PI / 2 - (turn / MAX_TURN) * TAU * 0.999, true);
        g.stroke();
      },
    };
  },
};
