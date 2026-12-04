import { describe, expect, it } from 'vitest';
import { IN_DEV, TOYS } from './index';
import { VERB_BY_ID } from '../data/verbs';
import { Sound } from '../engine/sound';
import type { Ctx, Pointer } from '../engine/types';

describe('toys', () => {
  it('every toy belongs to a verb in the list', () => {
    for (const id of Object.keys(TOYS)) expect(VERB_BY_ID.has(id), id).toBe(true);
  });

  it('every toy marked as in development exists', () => {
    for (const id of IN_DEV) expect(TOYS[id], id).toBeDefined();
  });

  it('every hint ends with its verb ("たたいて割る", "つかんで伸ばす")', () => {
    for (const [id, def] of Object.entries(TOYS)) {
      const verb = VERB_BY_ID.get(id)!.verb;
      expect(def.hint.endsWith(verb), `${id}: ${def.hint}`).toBe(true);
    }
  });

  // Plays each toy for a few simulated seconds (press, drag, release) without drawing,
  // and checks nothing throws. Sound stays silent because it is never unlocked.
  for (const [id, def] of Object.entries(TOYS)) {
    it(`${id} runs without errors`, () => {
      const c: Ctx = { w: 800, h: 600, s: 600, dpr: 1, t: 0, sound: new Sound() };
      const p: Pointer = { x: 400, y: 330, vx: 0, vy: 0, down: false, kind: 'touch' };
      const toy = def.create(c);
      const dt = 1 / 60;
      for (let f = 0; f < 600; f++) {
        if (f === 30) {
          p.down = true;
          toy.down?.(p, c);
        }
        if (f > 30 && f < 300) {
          p.vx = Math.cos(f / 10) * 900;
          p.vy = Math.sin(f / 10) * 700;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          toy.move?.(p, c);
        }
        if (f === 300) {
          p.down = false;
          toy.up?.(p, c);
        }
        c.t += dt;
        toy.update(dt, p, c);
      }
      c.w = 390;
      c.h = 800;
      c.s = 390;
      toy.resize?.(c);
      toy.update(dt, p, c);
    });
  }
});
