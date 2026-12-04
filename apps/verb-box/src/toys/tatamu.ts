// 畳む: a folding screen of panels. Grab its right end and push it left to fold it up in a zigzag;
// pull it back out to open it. It stays where you leave it.
import type { ToyDef } from '../engine/types';
import { clamp, damp, rgba } from '../engine/lib';

const PANELS = 8;

export const tatamu: ToyDef = {
  hint: '端をつかんで畳む',
  create(c) {
    const L = () => Math.min(c.w * 0.86, c.s * 1.2) / PANELS; // panel width when flat
    const x0 = () => c.w / 2 - (L() * PANELS) / 2;
    const ph = () => c.s * 0.34;
    const cy = () => c.h * 0.54;
    let open = 1; // 0 = folded flat, 1 = fully open
    let target = 1;
    let held = false;
    let lastStep = PANELS;

    return {
      down(p) {
        const end = x0() + L() * PANELS * openW(open);
        if (Math.abs(p.x - end) < c.s * 0.12 && Math.abs(p.y - cy()) < ph() * 0.7) held = true;
      },
      move(p) {
        if (held) target = clamp((p.x - x0()) / (L() * PANELS), 0.06, 1);
      },
      up() {
        held = false;
      },
      update(dt) {
        open = damp(open, target, 14, dt);
        // a soft tick each time another panel folds or opens
        const step = Math.round(open * PANELS);
        if (step !== lastStep) {
          c.sound.noise({ freq: 1200 + step * 150, q: 4, dur: 0.03, vol: 0.06, type: 'bandpass', attack: 0.001 });
          if (step <= 1) c.sound.tone({ freq: 160, to: 110, dur: 0.12, vol: 0.12 });
          lastStep = step;
        }
      },
      draw(g) {
        const l = L();
        const x = x0();
        const w = openW(open) * l; // each panel's width on screen
        const fold = Math.acos(clamp(openW(open), 0, 1)); // angle each panel is turned away
        const h = ph();
        const y = cy();
        // floor shadow
        g.fillStyle = rgba('#000000', 0.3);
        g.fillRect(x, y + h / 2 + 4, w * PANELS, 6);
        for (let i = 0; i < PANELS; i++) {
          const left = x + i * w;
          // Panels lean alternately toward and away from you: the near edge grows, the far edge shrinks.
          const toward = i % 2 === 0;
          const persp = Math.sin(fold) * h * 0.12;
          const lt = toward ? persp : -persp;
          const rt = -lt;
          const light = toward ? 0.55 + 0.45 * Math.cos(fold) : 0.25 + 0.75 * Math.cos(fold);
          const v = Math.round(70 + light * 170);
          g.fillStyle = `rgb(${v},${v},${v - 4})`;
          g.beginPath();
          g.moveTo(left, y - h / 2 - lt);
          g.lineTo(left + w, y - h / 2 - rt);
          g.lineTo(left + w, y + h / 2 + rt * 0.3);
          g.lineTo(left, y + h / 2 + lt * 0.3);
          g.closePath();
          g.fill();
          g.strokeStyle = '#141416';
          g.lineWidth = 2;
          g.stroke();
          // a simple pattern so the folds read
          g.strokeStyle = rgba('#141416', 0.25);
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(left + w * 0.5, y - h / 2 - (lt + rt) / 2 + 8);
          g.lineTo(left + w * 0.5, y + h / 2 - 8);
          g.stroke();
        }
        // handle on the free end
        const ex = x + w * PANELS;
        g.fillStyle = held ? '#ffffff' : '#d2d2cd';
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(ex - 6, y - c.s * 0.05, 12, c.s * 0.1, 4);
        g.fill();
        g.stroke();
      },
    };
  },
};

/** Width of the folded screen as a fraction of its open width. */
function openW(open: number) {
  return open;
}
