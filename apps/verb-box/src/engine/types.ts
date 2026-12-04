import type { Sound } from './sound';

/** The one pointer a toy listens to (mouse, finger or pen). Positions are in CSS pixels. */
export interface Pointer {
  x: number;
  y: number;
  /** Smoothed velocity in px per second. */
  vx: number;
  vy: number;
  down: boolean;
  kind: 'mouse' | 'touch' | 'pen';
}

/** What a toy knows about its stage. */
export interface Ctx {
  w: number;
  h: number;
  /** min(w, h): the unit every toy sizes itself with, so it looks the same on a phone and a PC. */
  s: number;
  dpr: number;
  /** Seconds since the toy was created. */
  t: number;
  sound: Sound;
}

export interface Toy {
  resize?(c: Ctx): void;
  down?(p: Pointer, c: Ctx): void;
  move?(p: Pointer, c: Ctx): void;
  up?(p: Pointer, c: Ctx): void;
  update(dt: number, p: Pointer, c: Ctx): void;
  draw(g: CanvasRenderingContext2D, c: Ctx): void;
}

export interface ToyDef {
  /** One short line telling how to play. */
  hint: string;
  create(c: Ctx): Toy;
}
