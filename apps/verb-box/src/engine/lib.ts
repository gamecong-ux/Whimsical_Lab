export const TAU = Math.PI * 2;

// Black-and-white only. The names are kept so toys can still pick different shades.
export const COLORS = {
  warm: '#f4f4f0',
  teal: '#d2d2cd',
  blue: '#b6b6b1',
  pink: '#e4e4df',
  violet: '#9e9e99',
  text: '#e4e4e0',
} as const;

export const PALETTE = [COLORS.warm, COLORS.teal, COLORS.blue, COLORS.pink, COLORS.violet];

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Frame-rate independent ease toward a target: rate ≈ how many "time constants" per second. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;

export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Soft round light: the basic "glow" every toy is built from. */
export function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1) {
  if (r <= 0 || alpha <= 0) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(color, alpha));
  gr.addColorStop(0.4, rgba(color, alpha * 0.35));
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}

export function circle(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TAU);
}

const PENTA = [0, 2, 4, 7, 9];
/** Pentatonic scale, so random notes always sound pleasant together. */
export function note(step: number, base = 220): number {
  const oct = Math.floor(step / 5);
  const i = ((step % 5) + 5) % 5;
  return base * 2 ** (oct + PENTA[i] / 12);
}

/** Small seeded random generator (for things that must look the same every time, like page motifs). */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Offscreen canvas sized for the stage (device pixels), drawn in CSS pixels. */
export function offscreen(w: number, h: number, dpr: number) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * dpr));
  cv.height = Math.max(1, Math.round(h * dpr));
  const g = cv.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { cv, g };
}

/** A UI-style block: flat face, light top-left edge, dark bottom-right edge, dark outline. */
export function drawBlock(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tone: 'white' | 'dark' = 'white', bevel = 3) {
  const [face, hi, lo] = tone === 'white' ? ['#e8e8e4', '#ffffff', '#b4b4b0'] : ['#3a3a3d', '#505054', '#232325'];
  g.fillStyle = '#141416';
  g.fillRect(x, y, w, h);
  const b = Math.min(bevel, w / 4, h / 4);
  g.fillStyle = face;
  g.fillRect(x + 2, y + 2, w - 4, h - 4);
  g.fillStyle = hi;
  g.fillRect(x + 2, y + 2, w - 4, b);
  g.fillRect(x + 2, y + 2, b, h - 4);
  g.fillStyle = lo;
  g.fillRect(x + 2, y + h - 2 - b, w - 4, b);
  g.fillRect(x + w - 2 - b, y + 2, b, h - 4);
}
