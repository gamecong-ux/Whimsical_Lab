// 巻き取る: turn the reel by circling around it; the string winds up and lifts the weight.
// Let go and the weight slowly pulls the string back out.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, rgba } from '../engine/lib';

// The handle turns the spool through a gear: one turn of the handle winds only this much of one spool turn,
// so it takes many turns to lift the weight all the way.
const GEAR = 0.2;
const UNWIND = 20; // how fast the weight pulls it back out

export const makitoru: ToyDef = {
  hint: '回して巻き取る',
  create(c) {
    const cx = () => c.w / 2;
    const cy = () => c.h * 0.4;
    const R0 = () => c.s * 0.05; // empty spool radius
    const maxLen = () => c.h * 0.36; // string length when fully unwound
    let wound = 0; // px of string on the spool
    let angle = 0;
    let omega = 0; // free spin speed when not held
    let held = false;
    let lastA = 0;
    let clickAcc = 0;
    const spoolR = () => Math.sqrt(R0() ** 2 + wound * c.s * 0.004); // thicker as it fills
    const minLen = () => spoolR() + c.s * 0.05;

    const turn = (da: number) => {
      // Positive = clockwise = winding up.
      const r = spoolR();
      const before = wound;
      wound = clamp(wound + da * r * GEAR, 0, maxLen() - minLen());
      const real = (wound - before) / (r * GEAR);
      angle += real;
      clickAcc += Math.abs(real);
      if (clickAcc > 0.5) {
        clickAcc = 0;
        const k = wound / (maxLen() - minLen());
        c.sound.noise({ freq: 2500 + k * 2000, q: 6, dur: 0.025, vol: 0.08, type: 'bandpass', attack: 0.001 });
      }
      if (before < maxLen() - minLen() && wound >= maxLen() - minLen()) c.sound.tone({ freq: 300, to: 200, dur: 0.12, vol: 0.08, type: 'square' });
    };

    return {
      down(p) {
        held = true;
        omega = 0;
        lastA = Math.atan2(p.y - cy(), p.x - cx());
      },
      move(p) {
        if (!held) return;
        const a = Math.atan2(p.y - cy(), p.x - cx());
        let da = a - lastA;
        if (da > Math.PI) da -= TAU;
        if (da < -Math.PI) da += TAU;
        lastA = a;
        if (Math.hypot(p.x - cx(), p.y - cy()) > c.s * 0.03) turn(da);
      },
      up() {
        held = false;
      },
      update(dt) {
        if (!held && wound > 0) {
          // The weight unwinds it, slowly, held back by friction.
          omega += (-UNWIND - omega * 2.5) * dt;
          turn(omega * dt);
          if (wound <= 0) omega = 0;
        }
      },
      draw(g) {
        const x = cx();
        const y = cy();
        const r = spoolR();
        const len = maxLen() - wound;
        // string from the right side of the spool down to the weight
        const sx = x + r;
        const wy = y + len;
        g.strokeStyle = rgba(COLORS.text, 0.85);
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(sx, y);
        g.lineTo(sx, wy);
        g.stroke();
        // weight: a block
        const ws = c.s * 0.07;
        g.fillStyle = '#141416';
        g.fillRect(sx - ws / 2, wy, ws, ws);
        g.fillStyle = '#e8e8e4';
        g.fillRect(sx - ws / 2 + 2, wy + 2, ws - 4, ws - 4);
        g.fillStyle = '#ffffff';
        g.fillRect(sx - ws / 2 + 2, wy + 2, ws - 4, 3);
        g.fillStyle = '#b4b4b0';
        g.fillRect(sx - ws / 2 + 2, wy + ws - 5, ws - 4, 3);
        // spool: flanges and wound thread
        const fl = R0() * 2.4;
        g.save();
        g.translate(x, y);
        g.fillStyle = '#3a3a3d';
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(0, 0, fl, 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = '#d2d2cd';
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.fill();
        // thread rings
        g.strokeStyle = 'rgba(20,20,22,0.25)';
        g.lineWidth = 1;
        for (let k = R0() + 3; k < r; k += 3) {
          g.beginPath();
          g.arc(0, 0, k, 0, TAU);
          g.stroke();
        }
        // handle: spins with the spool
        g.rotate(angle);
        g.fillStyle = '#e8e8e4';
        g.strokeStyle = '#141416';
        g.beginPath();
        g.arc(0, 0, R0() * 0.5, 0, TAU);
        g.fill();
        g.stroke();
        g.lineWidth = 3;
        g.strokeStyle = '#e8e8e4';
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(fl * 0.85, 0);
        g.stroke();
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(fl * 0.85, 0, c.s * 0.016, 0, TAU);
        g.fill();
        g.restore();
        // turning guide
        g.strokeStyle = rgba(COLORS.text, held ? 0.25 : 0.12);
        g.setLineDash([3, 6]);
        g.beginPath();
        g.arc(x, y, fl * 1.5, 0, TAU);
        g.stroke();
        g.setLineDash([]);
      },
    };
  },
};
