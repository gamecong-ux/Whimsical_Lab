// 引く: grab the cord hanging from the ceiling and pull it down; past a point it clicks and the light toggles.
import type { ToyDef } from '../engine/types';
import { COLORS, TAU, clamp, damp, glow, rgba } from '../engine/lib';

const CLICK_PULL = 0.09; // × c.s: how far down you must pull before it clicks

export const hiku: ToyDef = {
  hint: 'ひもをつかんで引く',
  create(c) {
    let pull = 0; // how far the handle is pulled down (px)
    let pv = 0;
    let sway = 0; // sideways offset of the handle (px)
    let sv = 0;
    let held = false;
    let grabY = 0;
    let clicked = false; // already clicked during this pull
    let on = false;
    let light = 0; // 0..1, eases toward on/off
    const cordX = () => c.w * 0.62;
    const restY = () => c.h * 0.48;
    const bulbX = () => c.w * 0.38;
    const bulbY = () => c.h * 0.34;
    const handle = () => ({ x: cordX() + sway, y: restY() + pull });

    return {
      down(p) {
        const h = handle();
        const nearCord = Math.abs(p.x - cordX()) < c.s * 0.06 && p.y < h.y + c.s * 0.06;
        if (Math.hypot(p.x - h.x, p.y - h.y) > c.s * 0.09 && !nearCord) return;
        held = true;
        grabY = p.y - pull;
        clicked = false;
      },
      move(p) {
        if (!held) return;
        pull = clamp(p.y - grabY, -c.s * 0.02, c.s * 0.2);
        sway = clamp((p.x - cordX()) * 0.5, -c.s * 0.08, c.s * 0.08);
        if (!clicked && pull > c.s * CLICK_PULL) {
          clicked = true;
          on = !on;
          c.sound.noise({ freq: 3000, dur: 0.03, vol: 0.2, type: 'highpass', attack: 0.001 });
          c.sound.tone({ freq: on ? 880 : 440, to: on ? 1320 : 330, dur: 0.12, vol: 0.06, type: 'sine', delay: 0.02 });
        }
      },
      up() {
        if (!held) return;
        held = false;
        if (pull > c.s * 0.03) c.sound.tone({ freq: 300, to: 200, dur: 0.1, vol: 0.04, type: 'triangle' });
      },
      update(dt) {
        if (!held) {
          // Springs back up with a small bounce, and the handle swings a little.
          pv += (-pull * 220 - pv * 14) * dt;
          pull += pv * dt;
          sv += (-sway * 30 - sv * 2.2) * dt;
          sway += sv * dt;
        } else {
          pv = 0;
          sv = 0;
        }
        light = damp(light, on ? 1 : 0, on ? 10 : 5, dt);
      },
      draw(g) {
        const bx = bulbX();
        const by = bulbY();
        // Light filling the room.
        if (light > 0.01) {
          g.globalCompositeOperation = 'lighter';
          glow(g, bx, by, c.s * 1.1, COLORS.warm, 0.35 * light);
          glow(g, bx, by, c.s * 0.25, '#ffffff', 0.6 * light);
          g.globalCompositeOperation = 'source-over';
        }
        // Lamp: wire, shade, bulb.
        g.strokeStyle = rgba(COLORS.text, 0.35);
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(bx, 0);
        g.lineTo(bx, by - c.s * 0.06);
        g.stroke();
        g.fillStyle = '#3a3a3d';
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(bx - c.s * 0.03, by - c.s * 0.06);
        g.lineTo(bx + c.s * 0.03, by - c.s * 0.06);
        g.lineTo(bx + c.s * 0.09, by);
        g.lineTo(bx - c.s * 0.09, by);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = light > 0.5 ? '#ffffff' : rgba('#e4e4e0', 0.25 + 0.75 * light);
        g.beginPath();
        g.arc(bx, by + c.s * 0.02, c.s * 0.028, 0, TAU);
        g.fill();
        // Cord and handle.
        const h = handle();
        g.strokeStyle = rgba(COLORS.text, 0.6);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(cordX(), 0);
        g.quadraticCurveTo(cordX() + sway * 0.3, (h.y - c.s * 0.03) * 0.6, h.x, h.y - c.s * 0.03);
        g.stroke();
        const ready = clamp(pull / (c.s * CLICK_PULL), 0, 1);
        g.fillStyle = '#e8e8e4';
        g.strokeStyle = '#141416';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(h.x, h.y, c.s * 0.022, c.s * 0.034, 0, 0, TAU);
        g.fill();
        g.stroke();
        if (held) {
          g.strokeStyle = rgba('#ffffff', 0.3 + 0.6 * ready);
          g.lineWidth = 2;
          g.beginPath();
          g.arc(h.x, h.y, c.s * 0.05, -Math.PI / 2, -Math.PI / 2 + TAU * ready);
          g.stroke();
        }
      },
    };
  },
};
