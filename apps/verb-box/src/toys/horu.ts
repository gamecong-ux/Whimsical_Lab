// 掘る: drag through the layered ground to dig tunnels and find buried crystals.
import type { ToyDef } from '../engine/types';
import { COLORS, PALETTE, TAU, dist, glow, note, offscreen, pick, rand, rgba } from '../engine/lib';

interface Gem {
  x: number;
  y: number;
  r: number;
  color: string;
  found: number; // 0 = buried, then grows to 1 after it is uncovered
  rot: number;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  color: string;
}

const LAYERS = ['#4a4a4c', '#424244', '#39393b', '#303032', '#27272a'];

export const horu: ToyDef = {
  hint: 'なぞって掘る',
  create(c) {
    let dirt: { cv: HTMLCanvasElement; g: CanvasRenderingContext2D } | null = null;
    let built = '';
    let gems: Gem[] = [];
    const bits: Bit[] = [];
    let last: { x: number; y: number } | null = null;
    let found = 0;
    const top = () => c.h * 0.3;
    const digR = () => c.s * 0.045;
    const bandH = () => (c.h - top()) / LAYERS.length;
    let btnPress = 0; // 1 right after the refill button is pressed
    // "埋めなおす" button: a block sitting on the ground at the right.
    const btn = () => {
      const w = 116;
      const h = 44;
      return { x: c.w - w - 12, y: top() - h - 10, w, h };
    };
    const onBtn = (x: number, y: number) => {
      const b = btn();
      return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    };

    const build = () => {
      dirt = offscreen(c.w, c.h, c.dpr);
      built = `${c.w}x${c.h}x${c.dpr}`;
      const g = dirt.g;
      const bh = bandH();
      for (let i = 0; i < LAYERS.length; i++) {
        g.fillStyle = LAYERS[i];
        g.beginPath();
        const y0 = top() + i * bh;
        g.moveTo(0, c.h);
        for (let x = 0; x <= c.w + 20; x += 20) g.lineTo(x, y0 + (i ? Math.sin(x * 0.01 + i * 2) * bh * 0.15 : 0));
        g.lineTo(c.w, c.h);
        g.closePath();
        g.fill();
      }
      for (let i = 0; i < (c.w * c.h) / 500; i++) {
        const y = rand(top(), c.h);
        g.fillStyle = rgba('#e4e4e0', rand(0.03, 0.12));
        g.fillRect(rand(0, c.w), y, rand(1, 3), rand(1, 2));
      }
      const lg = g.createLinearGradient(0, top() - 2, 0, top() + 8);
      lg.addColorStop(0, rgba(COLORS.warm, 0.5));
      lg.addColorStop(1, rgba(COLORS.warm, 0));
      g.fillStyle = lg;
      g.fillRect(0, top(), c.w, 8);
      gems = [];
      for (let i = 0; i < 9; i++) {
        gems.push({ x: rand(c.w * 0.08, c.w * 0.92), y: rand(top() + c.h * 0.08, c.h * 0.94), r: c.s * rand(0.018, 0.03), color: pick(PALETTE), found: 0, rot: rand(0, TAU) });
      }
      found = 0;
    };

    const dig = (x: number, y: number, vx: number, vy: number) => {
      if (!dirt || y < top() - digR()) return;
      const g = dirt.g;
      g.globalCompositeOperation = 'destination-out';
      g.lineCap = 'round';
      g.lineWidth = digR() * 2;
      g.beginPath();
      g.moveTo(last?.x ?? x, last?.y ?? y);
      g.lineTo(x, y);
      g.stroke();
      g.globalCompositeOperation = 'source-over';
      const moved = last ? dist(last.x, last.y, x, y) : digR();
      last = { x, y };
      if (moved > 1) {
        for (let i = 0; i < 3; i++) {
          bits.push({ x: x + rand(-1, 1) * digR(), y: y + rand(-1, 1) * digR(), vx: -vx * 0.15 + rand(-0.4, 0.4) * c.s, vy: -vy * 0.15 - rand(0.2, 0.8) * c.s, a: 1, color: '#a0a09c' });
        }
        if (c.sound.throttle('horu-crunch', 70)) c.sound.noise({ freq: rand(400, 1100), q: 1.2, dur: 0.08, vol: 0.14, attack: 0.002 });
      }
      for (const gm of gems) {
        if (gm.found === 0 && dist(x, y, gm.x, gm.y) < digR() + gm.r * 0.4) {
          gm.found = 0.001;
          found++;
          const base = 4 + (found % 5);
          [0, 2, 4].forEach((k, i) => c.sound.tone({ freq: note(base + k, 440), dur: 0.6, vol: 0.07, delay: i * 0.08 }));
          for (let i = 0; i < 14; i++) {
            const a = rand(0, TAU);
            bits.push({ x: gm.x, y: gm.y, vx: Math.cos(a) * c.s * 0.6, vy: Math.sin(a) * c.s * 0.6, a: 1, color: gm.color });
          }
        }
      }
    };

    return {
      resize() {
        if (`${c.w}x${c.h}x${c.dpr}` !== built) dirt = null;
      },
      down(p) {
        if (onBtn(p.x, p.y)) {
          // Fill the ground back in and bury new crystals.
          btnPress = 1;
          last = null;
          bits.length = 0;
          dirt = null;
          c.sound.noise({ freq: 300, q: 0.7, dur: 0.35, vol: 0.18, type: 'lowpass', attack: 0.01 });
          c.sound.tone({ freq: 180, to: 110, dur: 0.2, vol: 0.08 });
          return;
        }
        last = null;
        dig(p.x, p.y, 0, 0);
      },
      move(p) {
        if (p.down) dig(p.x, p.y, p.vx, p.vy);
      },
      up() {
        last = null;
      },
      update(dt) {
        btnPress = Math.max(0, btnPress - dt * 5);
        for (const b of bits) {
          b.vy += c.s * 2.2 * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.a -= dt * 1.4;
        }
        for (let i = bits.length - 1; i >= 0; i--) if (bits[i].a <= 0) bits.splice(i, 1);
        for (const gm of gems) {
          if (gm.found > 0) gm.found = Math.min(1, gm.found + dt * 1.5);
          gm.rot += dt * 0.4;
        }
      },
      draw(g, c2) {
        if (!dirt) build();
        g.fillStyle = '#141416';
        g.fillRect(0, top(), c.w, c.h - top());
        const drawGem = (gm: Gem) => {
          g.save();
          g.translate(gm.x, gm.y);
          g.rotate(gm.rot);
          g.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * TAU) / 6;
            const rr = i % 2 ? gm.r * 0.6 : gm.r;
            if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 1.3);
            else g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr * 1.3);
          }
          g.closePath();
          g.fillStyle = rgba(gm.color, 0.85);
          g.fill();
          g.strokeStyle = rgba('#ffffff', 0.6);
          g.stroke();
          g.restore();
        };
        for (const gm of gems) drawGem(gm);
        g.drawImage(dirt!.cv, 0, 0, c.w, c.h);
        g.globalCompositeOperation = 'lighter';
        for (const gm of gems) {
          if (gm.found <= 0) continue;
          glow(g, gm.x, gm.y, gm.r * (3 + 3 * gm.found), gm.color, 0.35 + 0.1 * Math.sin(c2.t * 3 + gm.x));
        }
        g.globalCompositeOperation = 'source-over';
        for (const gm of gems) if (gm.found > 0) drawGem(gm);
        for (const b of bits) {
          g.fillStyle = rgba(b.color, b.a);
          g.fillRect(b.x - 1.5, b.y - 1.5, 3, 3);
        }
        if (found > 0) {
          g.fillStyle = rgba(COLORS.text, 0.5);
          g.font = '13px system-ui, sans-serif';
          g.textAlign = 'center';
          g.fillText(`${found} / ${gems.length}`, c.w / 2, top() - 14);
        }
        // refill button (block style, sinks when pressed)
        const b = btn();
        const sink = btnPress > 0 ? 2 : 0;
        const bev = 3;
        g.fillStyle = '#141416';
        g.fillRect(b.x, b.y + sink, b.w, b.h);
        g.fillStyle = '#3a3a3d';
        g.fillRect(b.x + 2, b.y + 2 + sink, b.w - 4, b.h - 4);
        g.fillStyle = sink ? '#232325' : '#505054';
        g.fillRect(b.x + 2, b.y + 2 + sink, b.w - 4, bev);
        g.fillRect(b.x + 2, b.y + 2 + sink, bev, b.h - 4);
        g.fillStyle = sink ? '#505054' : '#232325';
        g.fillRect(b.x + 2, b.y + b.h - 2 - bev + sink, b.w - 4, bev);
        g.fillRect(b.x + b.w - 2 - bev, b.y + 2 + sink, bev, b.h - 4);
        g.fillStyle = '#e4e4e0';
        g.font = '700 14px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('埋めなおす', b.x + b.w / 2, b.y + b.h / 2 + sink + 1);
        g.textBaseline = 'alphabetic';
      },
    };
  },
};
